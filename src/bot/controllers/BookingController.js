const moment = require("moment-timezone")
const config = require("../../config/barbershop")
const DataModel = require("../models/DataModel")
const BotView = require("../views/BotView")
const { typing } = require("../../shared/utils")

class BookingController {
  constructor(
    client,
    {
      sessionModel,
      bookingRepository,
      typingFn = typing,
      nowProvider = () => moment().tz(config.TIMEZONE),
    } = {}
  ) {
    this.client = client
    this.sessionModel = sessionModel
    this.bookingRepository = bookingRepository
    this.typingFn = typingFn
    this.nowProvider = nowProvider
  }

  async handle(number, text, session, chat) {
    switch (session.step) {
      case "agendar_servico":
        return this.handleService(number, text, chat)
      case "agendar_barbeiro":
        return this.handleBarber(number, text, chat)
      case "agendar_data":
        return this.handleDate(number, text, session, chat)
      case "agendar_horario":
        return this.handleTime(number, text, session, chat)
      case "agendar_confirmacao":
        return this.handleConfirmation(number, text, session, chat)
      default:
        return false
    }
  }

  async handleService(number, text, chat) {
    if (/^\d+$/.test(text) && DataModel.SERVICOS[text]) {
      this.sessionModel.setData(number, "service", DataModel.SERVICOS[text])
      this.sessionModel.setStep(number, "agendar_barbeiro")
      await this.typingFn(chat)
      await this.client.sendMessage(number, BotView.menuBarbeiros())
      return true
    }

    await this.typingFn(chat, 1000)
    await this.client.sendMessage(
      number,
      BotView.erroOpcaoInvalida() + "\n\n" + BotView.menuServicos()
    )
    return true
  }

  async handleBarber(number, text, chat) {
    if (/^\d+$/.test(text) && DataModel.BARBEIROS[text]) {
      this.sessionModel.setData(number, "barber", DataModel.BARBEIROS[text])
      this.sessionModel.setStep(number, "agendar_data")
      await this.typingFn(chat)
      await this.client.sendMessage(number, BotView.solicitarData())
      return true
    }

    await this.typingFn(chat, 1000)
    await this.client.sendMessage(
      number,
      BotView.erroOpcaoInvalida() + "\n\n" + BotView.menuBarbeiros()
    )
    return true
  }

  async _getAvailableHours(dateMoment, dateStr, barber) {
    const baseHours = DataModel.getHorariosParaData(
      dateMoment,
      this.nowProvider()
    )
    if (!this.bookingRepository || baseHours.length === 0) {
      return baseHours
    }
    const booked = await this.bookingRepository.getBookedTimes(barber, dateStr)
    return baseHours.filter((hour) => !booked.includes(hour))
  }

  async handleDate(number, text, session, chat) {
    const dataRegex = /^(\d{2})\/(\d{2})\/(\d{4})$/
    if (!dataRegex.test(text)) {
      await this.typingFn(chat, 1000)
      await this.client.sendMessage(number, BotView.erroFormatoData())
      return true
    }

    const [, dd, mm, yyyy] = text.match(dataRegex)
    const data = moment.tz(
      `${yyyy}-${mm}-${dd}`,
      "YYYY-MM-DD",
      true,
      config.TIMEZONE
    )
    const now = this.nowProvider()

    if (!data.isValid() || data.isBefore(now, "day")) {
      await this.typingFn(chat, 1000)
      await this.client.sendMessage(number, BotView.erroDataInvalidaOuPassada())
      return true
    }

    if (data.day() === 0) {
      await this.typingFn(chat, 1000)
      await this.client.sendMessage(number, BotView.erroDomingoFechado())
      return true
    }

    const availableTimes = await this._getAvailableHours(
      data,
      text,
      session.data.barber
    )
    if (availableTimes.length === 0) {
      await this.typingFn(chat, 1000)
      await this.client.sendMessage(
        number,
        BotView.erroSemHorariosDisponiveis(text, session.data.barber)
      )
      return true
    }

    this.sessionModel.setData(number, "date", text)
    this.sessionModel.setData(number, "availableTimes", availableTimes)
    this.sessionModel.setStep(number, "agendar_horario")
    await this.typingFn(chat)
    await this.client.sendMessage(number, BotView.menuHorarios(availableTimes))
    return true
  }

  async handleTime(number, text, session, chat) {
    const availableTimes =
      session.data.availableTimes && session.data.availableTimes.length > 0
        ? session.data.availableTimes
        : DataModel.HORARIOS

    if (/^\d+$/.test(text)) {
      const idx = Number(text) - 1
      if (idx >= 0 && idx < availableTimes.length) {
        this.sessionModel.setData(number, "time", availableTimes[idx])
        this.sessionModel.setStep(number, "agendar_confirmacao")
        await this.typingFn(chat)
        await this.client.sendMessage(
          number,
          BotView.resumoAgendamento(this.sessionModel.get(number).data)
        )
        return true
      }
    }

    await this.typingFn(chat, 1000)
    await this.client.sendMessage(
      number,
      BotView.erroOpcaoInvalida() + "\n\n" + BotView.menuHorarios(availableTimes)
    )
    return true
  }

  async handleConfirmation(number, text, session, chat) {
    if (text === "1") {
      const data = session.data
      if (this.bookingRepository) {
        try {
          await this.bookingRepository.createBooking({
            customerNumber: number,
            service: data.service,
            barber: data.barber,
            date: data.date,
            time: data.time,
          })
        } catch (err) {
          if (err.code === "SLOT_TAKEN") {
            const [dd, mm, yyyy] = data.date.split("/")
            const dateMoment = moment.tz(
              `${yyyy}-${mm}-${dd}`,
              "YYYY-MM-DD",
              true,
              config.TIMEZONE
            )
            const remaining = await this._getAvailableHours(
              dateMoment,
              data.date,
              data.barber
            )
            this.sessionModel.setData(number, "availableTimes", remaining)
            this.sessionModel.setStep(
              number,
              remaining.length > 0 ? "agendar_horario" : "agendar_data"
            )
            await this.typingFn(chat, 1000)
            await this.client.sendMessage(
              number,
              BotView.erroHorarioOcupado(remaining)
            )
            return true
          }
          throw err
        }
      }

      await this.typingFn(chat, 2000)
      await this.client.sendMessage(number, BotView.agendamentoConfirmado(data))
      this.sessionModel.reset(number)
      return true
    }

    if (text === "2") {
      this.sessionModel.reset(number)
      await this.typingFn(chat, 1000)
      await this.client.sendMessage(number, BotView.agendamentoCancelado())
      this.sessionModel.setStep(number, "menu")
      return true
    }

    await this.typingFn(chat, 1000)
    await this.client.sendMessage(number, BotView.instrucaoConfirmacao())
    return true
  }
}

module.exports = BookingController
