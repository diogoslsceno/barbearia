const test = require("node:test")
const assert = require("node:assert/strict")
const moment = require("moment-timezone")
const { parsePortugueseDate } = require("../src/shared/dateParser")

const TZ = "America/Sao_Paulo"
const NOW = moment.tz("2026-12-16T11:30:00", "YYYY-MM-DDTHH:mm:ss", TZ) // Quarta-feira

test("parsePortugueseDate accepts slashes, spaces, hyphens, dots, and 2-digit years", () => {
  const inputs = [
    "18/12/2026",
    "18 12 2026",
    "18-12-2026",
    "18.12.2026",
    "18/12/26",
    "18 12 26",
  ]
  for (const input of inputs) {
    const res = parsePortugueseDate(input, NOW, TZ)
    assert.equal(res.ok, true, `Expected "${input}" to parse`)
    assert.equal(res.date.format("DD/MM/YYYY"), "18/12/2026")
  }
})

test("parsePortugueseDate accepts natural written dates with and without year", () => {
  assert.equal(
    parsePortugueseDate("18 de dezembro", NOW, TZ).date.format("DD/MM/YYYY"),
    "18/12/2026"
  )
  assert.equal(
    parsePortugueseDate("18 dezembro 2026", NOW, TZ).date.format("DD/MM/YYYY"),
    "18/12/2026"
  )
  assert.equal(
    parsePortugueseDate("dia 18 de dez", NOW, TZ).date.format("DD/MM/YYYY"),
    "18/12/2026"
  )
  assert.equal(
    parsePortugueseDate("5 de janeiro", NOW, TZ).date.format("DD/MM/YYYY"),
    "05/01/2027"
  )
  assert.equal(
    parsePortugueseDate("5/1", NOW, TZ).date.format("DD/MM/YYYY"),
    "05/01/2027"
  )
  assert.equal(
    parsePortugueseDate("dia 18", NOW, TZ).date.format("DD/MM/YYYY"),
    "18/12/2026"
  )
  assert.equal(
    parsePortugueseDate("20 de março de 2027", NOW, TZ).date.format("DD/MM/YYYY"),
    "20/03/2027"
  )
})

test("parsePortugueseDate accepts relative words and weekdays", () => {
  assert.equal(
    parsePortugueseDate("hoje", NOW, TZ).date.format("DD/MM/YYYY"),
    "16/12/2026"
  )
  assert.equal(
    parsePortugueseDate("amanhã", NOW, TZ).date.format("DD/MM/YYYY"),
    "17/12/2026"
  )
  assert.equal(
    parsePortugueseDate("depois de amanha", NOW, TZ).date.format("DD/MM/YYYY"),
    "18/12/2026"
  )
  assert.equal(
    parsePortugueseDate("sexta", NOW, TZ).date.format("DD/MM/YYYY"),
    "18/12/2026"
  )
  assert.equal(
    parsePortugueseDate("quarta que vem", NOW, TZ).date.format("DD/MM/YYYY"),
    "23/12/2026"
  )
})

test("parsePortugueseDate distinguishes invalid dates from invalid formats", () => {
  const invalidDate = parsePortugueseDate("31 de fevereiro", NOW, TZ)
  assert.equal(invalidDate.ok, false)
  assert.equal(invalidDate.reason, "invalid_date")

  const invalidFormat = parsePortugueseDate("qualquer dia aí", NOW, TZ)
  assert.equal(invalidFormat.ok, false)
  assert.equal(invalidFormat.reason, "invalid_format")
})
