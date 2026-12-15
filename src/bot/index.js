const qrcodeTerminal = require("qrcode-terminal")
const QRCode = require("qrcode")
const fs = require("fs")
const path = require("path")
const config = require("../config/barbershop")
const ChatController = require("./controllers/ChatController")

const DISCONNECT_REASON = {
  loggedOut: 401,
  forbidden: 403,
  connectionReplaced: 440,
  restartRequired: 515,
}

function createSilentLogger() {
  const noop = () => {}
  const logger = {
    level: "silent",
    trace: noop,
    debug: noop,
    info: noop,
    warn: noop,
    error: noop,
    fatal: noop,
    child() {
      return logger
    },
  }
  return logger
}

function unwrapMessageContent(message) {
  if (!message) return null
  if (message.ephemeralMessage?.message) {
    return unwrapMessageContent(message.ephemeralMessage.message)
  }
  if (message.viewOnceMessage?.message) {
    return unwrapMessageContent(message.viewOnceMessage.message)
  }
  if (message.viewOnceMessageV2?.message) {
    return unwrapMessageContent(message.viewOnceMessageV2.message)
  }
  return message
}

function extractMessageText(waMessage) {
  const content = unwrapMessageContent(waMessage?.message)
  if (!content) return ""
  return (
    content.conversation ||
    content.extendedTextMessage?.text ||
    content.imageMessage?.caption ||
    content.videoMessage?.caption ||
    content.buttonsResponseMessage?.selectedDisplayText ||
    content.listResponseMessage?.title ||
    ""
  )
}

async function defaultSocketFactory({ authPath }) {
  const baileys = await import("@whiskeysockets/baileys")
  const makeWASocket = baileys.default || baileys.makeWASocket
  const { useMultiFileAuthState, fetchLatestBaileysVersion, Browsers } = baileys

  fs.mkdirSync(authPath, { recursive: true })
  const { state, saveCreds } = await useMultiFileAuthState(authPath)
  const { version } = await fetchLatestBaileysVersion().catch(() => ({
    version: undefined,
  }))

  const sock = makeWASocket({
    ...(version ? { version } : {}),
    auth: state,
    logger: createSilentLogger(),
    browser: Browsers.ubuntu("Chrome"),
    markOnlineOnConnect: false,
  })

  return { sock, saveCreds }
}

class BarberBot {
  constructor({
    authPath = config.AUTH_DIR,
    qrPath = config.QR_FILE,
    restartDelayMs = 5000,
    socketFactory = defaultSocketFactory,
  } = {}) {
    this.authPath = authPath
    this.qrPath = qrPath
    this.restartDelayMs = restartDelayMs
    this.socketFactory = socketFactory
    this.isRestarting = false
    this.isShuttingDown = false
    this._restartTimer = null
    this.sock = null
    this.chatController = null
    this.clientAdapter = {
      sendMessage: async (jid, text) => {
        if (!this.sock) {
          throw new Error("Socket WhatsApp não está conectado.")
        }
        await this.sock.sendMessage(jid, { text })
      },
    }
  }

  _ensureChatController() {
    if (!this.chatController) {
      this.chatController = new ChatController(this.clientAdapter)
    }
  }

  _normalizeIncomingMessage(waMsg) {
    const remoteJid = waMsg?.key?.remoteJid
    if (!remoteJid || !waMsg.message) return null
    if (
      remoteJid === "status@broadcast" ||
      remoteJid.endsWith("@g.us") ||
      remoteJid.endsWith("@newsletter")
    ) {
      return null
    }

    return {
      from: remoteJid,
      fromMe: Boolean(waMsg.key?.fromMe),
      body: extractMessageText(waMsg),
      getChat: async () => ({
        isGroup: remoteJid.endsWith("@g.us"),
        sendStateTyping: async () => {
          if (this.sock && typeof this.sock.sendPresenceUpdate === "function") {
            await this.sock
              .sendPresenceUpdate("composing", remoteJid)
              .catch(() => {})
          }
        },
      }),
    }
  }

  async initialize() {
    if (this.isShuttingDown) return

    this._ensureChatController()
    const { sock, saveCreds } = await this.socketFactory({
      authPath: this.authPath,
    })
    this.sock = sock

    sock.ev.on("creds.update", saveCreds)

    sock.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect, qr } = update

      if (qr) {
        console.log("📲 Escaneie o QR Code abaixo com o WhatsApp:")
        qrcodeTerminal.generate(qr, { small: true })
        try {
          fs.mkdirSync(path.dirname(this.qrPath), { recursive: true })
          await QRCode.toFile(this.qrPath, qr)
          console.log(`💾 QR Code também salvo como imagem em: ${this.qrPath}`)
        } catch (err) {
          console.error("⚠️ Erro ao salvar imagem do QR Code:", err)
        }
      }

      if (connection === "open") {
        console.log("✅ WhatsApp conectado! Bot da Barber (Baileys) rodando.")
        this.deleteQrFile()
      }

      if (connection === "close") {
        const statusCode =
          lastDisconnect?.error?.output?.statusCode ??
          lastDisconnect?.error?.statusCode

        if (statusCode === DISCONNECT_REASON.connectionReplaced) {
          console.error(
            "⚠️ Sessão substituída por outro dispositivo/instância. Reconexão automática interrompida."
          )
          return
        }

        const shouldClearAuth =
          statusCode === DISCONNECT_REASON.loggedOut ||
          statusCode === DISCONNECT_REASON.forbidden

        console.log(
          `⚠️ Conexão WhatsApp fechada (código: ${statusCode ?? "desconhecido"}).`
        )
        await this.restart({
          clearAuth: shouldClearAuth,
          immediate: statusCode === DISCONNECT_REASON.restartRequired,
        })
      }
    })

    sock.ev.on("messages.upsert", ({ messages = [], type }) => {
      if (type !== "notify") return
      for (const waMsg of messages) {
        const normalized = this._normalizeIncomingMessage(waMsg)
        if (normalized) {
          this.chatController.handleMessage(normalized)
        }
      }
    })
  }

  async restart({ clearAuth = false, immediate = false } = {}) {
    if (this.isRestarting || this.isShuttingDown) return
    this.isRestarting = true

    console.log(
      clearAuth
        ? "🔄 Sessão encerrada. Limpando credenciais e gerando novo pareamento..."
        : "🔄 Reconectando ao WhatsApp preservando credenciais..."
    )

    try {
      if (this.sock && typeof this.sock.end === "function") {
        await Promise.resolve(this.sock.end(undefined)).catch(() => {})
      }
    } catch (err) {
      console.error("⚠️ Erro ao encerrar socket:", err)
    }
    this.sock = null

    if (clearAuth && fs.existsSync(this.authPath)) {
      try {
        fs.rmSync(this.authPath, { recursive: true, force: true })
        console.log("🧹 Credenciais de autenticação removidas com sucesso.")
      } catch (err) {
        console.error("⚠️ Erro ao limpar diretório de autenticação:", err)
      }
    }

    this.deleteQrFile()

    const delayMs = immediate ? 0 : this.restartDelayMs
    console.log(
      `⏳ Reiniciando conexão do bot em ${delayMs / 1000} segundos...`
    )
    this._restartTimer = setTimeout(() => {
      this._restartTimer = null
      this.isRestarting = false
      if (!this.isShuttingDown) {
        this.initialize().catch((err) => {
          console.error("❌ Erro ao reinicializar socket Baileys:", err)
        })
      }
    }, delayMs)
  }

  deleteQrFile() {
    if (fs.existsSync(this.qrPath)) {
      try {
        fs.unlinkSync(this.qrPath)
        console.log("🗑️ Arquivo de QR Code temporário removido.")
      } catch (err) {
        console.error("⚠️ Erro ao deletar o arquivo do QR Code:", err)
      }
    }
  }

  async shutdown() {
    this.isShuttingDown = true
    if (this._restartTimer) {
      clearTimeout(this._restartTimer)
      this._restartTimer = null
    }
    if (this.chatController) {
      this.chatController.dispose()
    }
    if (this.sock && typeof this.sock.end === "function") {
      await Promise.resolve(this.sock.end(undefined)).catch(() => {})
    }
    this.sock = null
    this.deleteQrFile()
  }
}

BarberBot.extractMessageText = extractMessageText
module.exports = BarberBot
