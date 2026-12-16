const moment = require("moment-timezone")
const config = require("../config/barbershop")
const { normalizeInput } = require("./inputParser")

const MONTHS = {
  jan: "01",
  janeiro: "01",
  fev: "02",
  fevereiro: "02",
  mar: "03",
  marco: "03",
  abr: "04",
  abril: "04",
  mai: "05",
  maio: "05",
  jun: "06",
  junho: "06",
  jul: "07",
  julho: "07",
  ago: "08",
  agosto: "08",
  set: "09",
  setembro: "09",
  out: "10",
  outubro: "10",
  nov: "11",
  novembro: "11",
  dez: "12",
  dezembro: "12",
}

const WEEKDAYS = {
  domingo: 0,
  segunda: 1,
  terca: 2,
  quarta: 3,
  quinta: 4,
  sexta: 5,
  sabado: 6,
}

function pad2(value) {
  return String(value).padStart(2, "0")
}

function normalizeYear(rawYear) {
  if (!rawYear) return null
  if (rawYear.length === 2) return 2000 + Number(rawYear)
  return Number(rawYear)
}

function buildStrictDate(day, month, year, timezone) {
  return moment.tz(
    `${year}-${pad2(month)}-${pad2(day)}`,
    "YYYY-MM-DD",
    true,
    timezone
  )
}

function resolveWithOptionalYear(day, month, rawYear, now, timezone) {
  const explicitYear = normalizeYear(rawYear)
  if (explicitYear !== null) {
    const parsed = buildStrictDate(day, month, explicitYear, timezone)
    return parsed.isValid()
      ? { ok: true, date: parsed }
      : { ok: false, reason: "invalid_date" }
  }

  const currentYear = now.year()
  let candidate = buildStrictDate(day, month, currentYear, timezone)

  if (!candidate.isValid()) {
    // Trata 29/02 sem ano tentando o próximo ano bissexto
    if (Number(day) === 29 && Number(month) === 2) {
      for (let offset = 1; offset <= 4; offset++) {
        const leap = buildStrictDate(day, month, currentYear + offset, timezone)
        if (leap.isValid()) {
          return { ok: true, date: leap }
        }
      }
    }
    return { ok: false, reason: "invalid_date" }
  }

  if (candidate.isBefore(now, "day")) {
    candidate = buildStrictDate(day, month, currentYear + 1, timezone)
    if (!candidate.isValid()) {
      return { ok: false, reason: "invalid_date" }
    }
  }

  return { ok: true, date: candidate }
}

/**
 * Interpreta datas em formatos numéricos (DD/MM/YYYY, DD MM YYYY, DD-MM-YYYY, DD/MM)
 * e linguagem natural simples em português ("18 de dezembro", "amanhã", "sexta").
 */
function parsePortugueseDate(
  input,
  now = moment().tz(config.TIMEZONE),
  timezone = config.TIMEZONE
) {
  const normalized = normalizeInput(input)
  if (!normalized) {
    return { ok: false, reason: "invalid_format" }
  }

  if (normalized === "hoje") {
    return { ok: true, date: now.clone().startOf("day") }
  }
  if (normalized === "amanha") {
    return { ok: true, date: now.clone().startOf("day").add(1, "day") }
  }
  if (normalized === "depois de amanha") {
    return { ok: true, date: now.clone().startOf("day").add(2, "days") }
  }

  const weekdayMatch = normalized.match(
    /^(?:na\s+|proxima\s+|proximo\s+)?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-?feira)?(?:\s+(que vem|proxima|proximo))?$/
  )
  if (weekdayMatch) {
    const targetDay = WEEKDAYS[weekdayMatch[1]]
    const forceNextWeek = Boolean(
      weekdayMatch[2] || /^(proxima|proximo)\b/.test(normalized)
    )
    let diff = (targetDay - now.day() + 7) % 7
    if (diff === 0 && forceNextWeek) {
      diff = 7
    }
    return { ok: true, date: now.clone().startOf("day").add(diff, "days") }
  }

  const numericMatch = normalized.match(
    /^(?:dia\s+)?(\d{1,2})\s*[\/\-. ]\s*(\d{1,2})(?:\s*[\/\-. ]\s*(\d{2}|\d{4}))?$/
  )
  if (numericMatch) {
    const [, day, month, year] = numericMatch
    return resolveWithOptionalYear(day, month, year, now, timezone)
  }

  const writtenMatch = normalized.match(
    /^(?:dia\s+)?(\d{1,2})\s*(?:de\s+)?([a-z]+)(?:\s*(?:de\s+)?(\d{2}|\d{4}))?$/
  )
  if (writtenMatch) {
    const [, day, monthWord, year] = writtenMatch
    const month = MONTHS[monthWord]
    if (!month) {
      return { ok: false, reason: "invalid_format" }
    }
    return resolveWithOptionalYear(day, month, year, now, timezone)
  }

  const dayOnlyMatch = normalized.match(/^dia\s+(\d{1,2})$/)
  if (dayOnlyMatch) {
    const day = Number(dayOnlyMatch[1])
    if (day < 1 || day > 31) {
      return { ok: false, reason: "invalid_date" }
    }
    const baseMonth = now.clone().startOf("month")
    let candidate = buildStrictDate(
      day,
      baseMonth.month() + 1,
      baseMonth.year(),
      timezone
    )
    if (!candidate.isValid() || candidate.isBefore(now, "day")) {
      const nextMonth = baseMonth.clone().add(1, "month")
      candidate = buildStrictDate(
        day,
        nextMonth.month() + 1,
        nextMonth.year(),
        timezone
      )
    }
    return candidate.isValid()
      ? { ok: true, date: candidate }
      : { ok: false, reason: "invalid_date" }
  }

  return { ok: false, reason: "invalid_format" }
}

module.exports = {
  parsePortugueseDate,
}
