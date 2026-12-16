const test = require("node:test")
const assert = require("node:assert/strict")
const DataModel = require("../src/bot/models/DataModel")
const {
  parseOptionNumber,
  isGreetingOrMenu,
  isBackCommand,
  resolveMainMenuOption,
  resolveServiceChoice,
  resolveBarberChoice,
  resolveTimeChoice,
  resolveConfirmationChoice,
} = require("../src/shared/inputParser")

test("parseOptionNumber normalizes digits, punctuation, emoji keycaps, and labels", () => {
  assert.equal(parseOptionNumber("1"), "1")
  assert.equal(parseOptionNumber("1."), "1")
  assert.equal(parseOptionNumber("2)"), "2")
  assert.equal(parseOptionNumber("3️⃣"), "3")
  assert.equal(parseOptionNumber("opção 2"), "2")
  assert.equal(parseOptionNumber("1abc"), null)
})

test("isGreetingOrMenu handles punctuation and accents", () => {
  assert.equal(isGreetingOrMenu("Oi!"), true)
  assert.equal(isGreetingOrMenu("Bom dia."), true)
  assert.equal(isGreetingOrMenu("Olá!"), true)
  assert.equal(isGreetingOrMenu("Oi, quero agendar"), false)
})

test("resolveMainMenuOption detects numeric and natural-language intents", () => {
  assert.equal(resolveMainMenuOption("Oi, quero agendar um horário"), "1")
  assert.equal(resolveMainMenuOption("quais os preços?"), "2")
  assert.equal(resolveMainMenuOption("falar com atendente"), "3")
  assert.equal(resolveMainMenuOption("qual o endereço e horário de funcionamento?"), "4")
  assert.equal(resolveMainMenuOption("tudo bem?"), null)
})

test("resolveServiceChoice and resolveBarberChoice match numbers and natural text", () => {
  assert.equal(
    resolveServiceChoice("corte e barba", DataModel.SERVICOS).nome,
    "Corte e Barba"
  )
  assert.equal(
    resolveServiceChoice("os dois", DataModel.SERVICOS).nome,
    "Corte e Barba"
  )
  assert.equal(
    resolveServiceChoice("barba", DataModel.SERVICOS).nome,
    "Barba Completa"
  )
  assert.equal(
    resolveServiceChoice("corte", DataModel.SERVICOS).nome,
    "Corte Normal"
  )

  assert.equal(resolveBarberChoice("com o Tiago", DataModel.BARBEIROS), "Tiago")
  assert.equal(resolveBarberChoice("carlos!", DataModel.BARBEIROS), "Carlos")
  assert.equal(resolveBarberChoice("João", DataModel.BARBEIROS), null)
})

test("resolveTimeChoice accepts option index and written times", () => {
  const times = ["11:00", "13:00", "14:00", "15:00"]
  assert.equal(resolveTimeChoice("1", times), "11:00")
  assert.equal(resolveTimeChoice("14:00", times), "14:00")
  assert.equal(resolveTimeChoice("14h", times), "14:00")
  assert.equal(resolveTimeChoice("às 14 horas", times), "14:00")
  assert.equal(resolveTimeChoice("14", times), "14:00")
  assert.equal(resolveTimeChoice("19:00", times), null)
  assert.equal(resolveTimeChoice("1abc", times), null)
})

test("resolveConfirmationChoice and isBackCommand handle natural Portuguese replies", () => {
  assert.equal(resolveConfirmationChoice("sim!"), "confirm")
  assert.equal(resolveConfirmationChoice("confirmo"), "confirm")
  assert.equal(resolveConfirmationChoice("ok"), "confirm")
  assert.equal(resolveConfirmationChoice("não"), "cancel")
  assert.equal(resolveConfirmationChoice("cancelar"), "cancel")
  assert.equal(resolveConfirmationChoice("talvez"), null)
  assert.equal(isBackCommand("voltar"), true)
})
