const moment = require("moment-timezone")
const config = require("../../config/barbershop")
const BotView = require("../views/BotView")
const SessionModel = require("../models/SessionModel")
const BookingRepository = require("../models/BookingRepository")
const BookingController = require("./BookingController")
const MessageQueue = require("../services/MessageQueue")
const { typing } = require("../../shared/utils")
const {
  isGreetingOrMenu,
  resolveMainMenuOption,
} = require("../../shared/inputParser")

class ChatController {
  constructor(
    client,
    {
      sessionModel = new SessionModel(),
      bookingRepository = new BookingRepository(),
      typingFn = typing,
      nowProvider = () => moment().tz(config.TIMEZONE),
      queue = new MessageQueue(),
    } = {}
  ) {
    this.client = client
    this.sessionModel = sessionModel
    this.bookingRepository = bookingRepository
    this.typingFn = typingFn
    this.nowProvider = nowProvider
    this.queue = queue
    this.bookingController = new BookingController(client, {
      sessionModel,
      bookingRepository,
      typingFn,
      nowProvider,
    })
  }

  handleMessage(msg) {
    if (
      !msg ||
      !msg.from ||
      msg.fromMe ||
      msg.from === "status@broadcast" ||
      msg.from.endsWith("@g.us")
    ) {
      return Promise.resolve()
    }

    const number = msg.from
    return this.queue.enqueue(number, async () => {
      const chat =
        typeof msg.getChat === "function" ? await msg.getChat() : null
      if (chat && chat.isGroup) return
      await this._processMessage(msg, chat)
    })
  }

  async _processMessage(msg, chat) {
    try {
      const number = msg.from
      const text = msg.body ? msg.body.trim() : ""
      const session = this.sessionModel.get(number)

      if (isGreetingOrMenu(text)) {
        this.sessionModel.reset(number)
        await this.typingFn(chat)
        await this.client.sendMessage(
          number,
          BotView.mensagemBoasVindas(this.nowProvider())
        )
        this.sessionModel.setStep(number, "menu")
        return
      }

      if (session.step === "start") {
        const directIntent = resolveMainMenuOption(text)
        if (directIntent) {
          await this._handleMainMenu(number, directIntent, chat)
          return
        }
        await this.typingFn(chat)
        await this.client.sendMessage(
          number,
          BotView.mensagemBoasVindas(this.nowProvider())
        )
        this.sessionModel.setStep(number, "menu")
        return
      }

      const handledByBooking = await this.bookingController.handle(
        number,
        text,
        session,
        chat
      )
      if (handledByBooking) return

      if (session.step === "menu") {
        await this._handleMainMenu(number, text, chat)
        return
      }

      await this.typingFn(chat, 1000)
      await this.client.sendMessage(
        number,
        BotView.mensagemBoasVindas(this.nowProvider())
      )
      this.sessionModel.setStep(number, "menu")
    } catch (err) {
      console.error("❌ Erro interno no processamento da mensagem:", err)
    }
  }

  async _handleMainMenu(number, text, chat) {
    const option = resolveMainMenuOption(text)
    switch (option) {
      case "1":
      case "2":
        this.sessionModel.setStep(number, "agendar_servico")
        await this.typingFn(chat)
        await this.client.sendMessage(number, BotView.menuServicos())
        break
      case "3":
        await this.typingFn(chat)
        await this.client.sendMessage(number, BotView.atendimentoHumano())
        break
      case "4":
        await this.typingFn(chat)
        await this.client.sendMessage(number, BotView.localizacaoEHorarios())
        break
      default:
        await this.typingFn(chat, 1000)
        await this.client.sendMessage(
          number,
          BotView.erroOpcaoInvalida() + "\n\n" + BotView.menuPrincipal()
        )
        this.sessionModel.setStep(number, "menu")
    }
  }

  dispose() {
    if (this.sessionModel && typeof this.sessionModel.stopCleanup === "function") {
      this.sessionModel.stopCleanup()
    }
  }
}

module.exports = ChatController
