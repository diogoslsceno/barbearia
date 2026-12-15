const test = require("node:test")
const assert = require("node:assert/strict")
const EventEmitter = require("node:events")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")

const BarberBot = require("../src/bot/index")

class FakeSocket {
  constructor() {
    this.ev = new EventEmitter()
    this.sentMessages = []
    this.presences = []
    this.ended = false
  }

  async sendMessage(jid, content) {
    this.sentMessages.push({ jid, content })
  }

  async sendPresenceUpdate(type, jid) {
    this.presences.push({ type, jid })
  }

  async end() {
    this.ended = true
  }
}

test("BarberBot preserves auth on transient disconnect (408), clears on loggedOut (401), and stops on connectionReplaced (440)", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "baileys-bot-"))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))

  const authPath = path.join(dir, ".baileys_auth")
  const qrPath = path.join(dir, ".baileys_cache", "qrcode.png")
  fs.mkdirSync(authPath, { recursive: true })
  fs.writeFileSync(path.join(authPath, "creds.json"), "{}")

  const sockets = []
  const bot = new BarberBot({
    authPath,
    qrPath,
    restartDelayMs: 15,
    socketFactory: async () => {
      const sock = new FakeSocket()
      sockets.push(sock)
      return { sock, saveCreds: async () => {} }
    },
  })

  await bot.initialize()
  assert.equal(sockets.length, 1)

  // Transient disconnect (408) preserves credentials and reconnects
  sockets[0].ev.emit("connection.update", {
    connection: "close",
    lastDisconnect: { error: { output: { statusCode: 408 } } },
  })
  await new Promise((r) => setTimeout(r, 45))
  assert.equal(fs.existsSync(path.join(authPath, "creds.json")), true)
  assert.equal(sockets.length, 2)

  // Session replaced (440) stops reconnection loop
  sockets[1].ev.emit("connection.update", {
    connection: "close",
    lastDisconnect: { error: { output: { statusCode: 440 } } },
  })
  await new Promise((r) => setTimeout(r, 45))
  assert.equal(sockets.length, 2)

  // Logged out (401) removes auth directory and restarts for fresh pairing
  sockets[1].ev.emit("connection.update", {
    connection: "close",
    lastDisconnect: { error: { output: { statusCode: 401 } } },
  })
  await new Promise((r) => setTimeout(r, 45))
  assert.equal(fs.existsSync(authPath), false)
  assert.equal(sockets.length, 3)

  await bot.shutdown()
})

test("BarberBot saves temporary QR and deletes it when connection opens", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "baileys-qr-"))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))

  const qrPath = path.join(dir, ".baileys_cache", "qrcode.png")
  const sock = new FakeSocket()
  const bot = new BarberBot({
    authPath: path.join(dir, ".baileys_auth"),
    qrPath,
    socketFactory: async () => ({ sock, saveCreds: async () => {} }),
  })

  await bot.initialize()
  sock.ev.emit("connection.update", { qr: "2@fake-qr-payload" })
  await new Promise((r) => setTimeout(r, 30))
  assert.equal(fs.existsSync(qrPath), true)

  sock.ev.emit("connection.update", { connection: "open" })
  assert.equal(fs.existsSync(qrPath), false)

  await bot.shutdown()
})

test("BarberBot prevents concurrent restarts when multiple close events fire", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "baileys-guard-"))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))

  const sockets = []
  const bot = new BarberBot({
    authPath: path.join(dir, ".baileys_auth"),
    qrPath: path.join(dir, ".baileys_cache", "qrcode.png"),
    restartDelayMs: 25,
    socketFactory: async () => {
      const sock = new FakeSocket()
      sockets.push(sock)
      return { sock, saveCreds: async () => {} }
    },
  })

  await bot.initialize()
  sockets[0].ev.emit("connection.update", {
    connection: "close",
    lastDisconnect: { error: { output: { statusCode: 408 } } },
  })
  sockets[0].ev.emit("connection.update", {
    connection: "close",
    lastDisconnect: { error: { output: { statusCode: 500 } } },
  })

  await new Promise((r) => setTimeout(r, 60))
  assert.equal(sockets.length, 2)
  await bot.shutdown()
})

test("BarberBot extracts Baileys message payloads, ignores append/groups/fromMe, and replies via sock.sendMessage", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "baileys-msg-"))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))

  assert.equal(
    BarberBot.extractMessageText({
      message: {
        ephemeralMessage: {
          message: { extendedTextMessage: { text: "oi" } },
        },
      },
    }),
    "oi"
  )

  const sock = new FakeSocket()
  const bot = new BarberBot({
    authPath: path.join(dir, ".baileys_auth"),
    qrPath: path.join(dir, ".baileys_cache", "qrcode.png"),
    socketFactory: async () => ({ sock, saveCreds: async () => {} }),
  })

  await bot.initialize()
  // Speed up typing delay during test
  bot.chatController.typingFn = async (chat) => {
    if (chat?.sendStateTyping) await chat.sendStateTyping()
  }
  bot.chatController.bookingController.typingFn = bot.chatController.typingFn

  // History sync ("append") should be ignored
  sock.ev.emit("messages.upsert", {
    type: "append",
    messages: [
      {
        key: { remoteJid: "5511999990001@s.whatsapp.net", fromMe: false },
        message: { conversation: "oi" },
      },
    ],
  })

  // Group and fromMe should be ignored
  sock.ev.emit("messages.upsert", {
    type: "notify",
    messages: [
      {
        key: { remoteJid: "123456@g.us", fromMe: false },
        message: { conversation: "oi" },
      },
      {
        key: { remoteJid: "5511999990001@s.whatsapp.net", fromMe: true },
        message: { conversation: "oi" },
      },
      {
        key: { remoteJid: "5511999990001@s.whatsapp.net", fromMe: false },
        message: { extendedTextMessage: { text: "oi" } },
      },
    ],
  })

  await new Promise((r) => setTimeout(r, 30))
  assert.equal(sock.sentMessages.length, 1)
  assert.equal(sock.sentMessages[0].jid, "5511999990001@s.whatsapp.net")
  assert.match(sock.sentMessages[0].content.text, /Menu Principal/)
  assert.deepEqual(sock.presences, [
    { type: "composing", jid: "5511999990001@s.whatsapp.net" },
  ])

  await bot.shutdown()
})
