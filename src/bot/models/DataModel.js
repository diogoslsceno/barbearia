const moment = require("moment-timezone")
const config = require("../../config/barbershop")

class DataModel {
  static get SERVICOS() {
    return config.SERVICOS
  }

  static get BARBEIROS() {
    return config.BARBEIROS
  }

  static get HORARIOS() {
    return config.WEEKDAY_HOURS
  }

  static get LOCALIZACAO() {
    return config.LOCALIZACAO
  }

  /**
   * Retorna os horários de funcionamento válidos para a data informada,
   * respeitando o expediente de sábado e filtrando horários já passados hoje.
   */
  static getHorariosParaData(targetDate, now = moment().tz(config.TIMEZONE)) {
    const dayOfWeek = targetDate.day()
    if (dayOfWeek === 0) return []

    const baseHours =
      dayOfWeek === 6 ? config.SATURDAY_HOURS : config.WEEKDAY_HOURS

    if (!targetDate.isSame(now, "day")) {
      return [...baseHours]
    }

    const currentMinutes = now.hour() * 60 + now.minute()
    return baseHours.filter((hourStr) => {
      const [h, m] = hourStr.split(":").map(Number)
      return h * 60 + m > currentMinutes
    })
  }
}

module.exports = DataModel
