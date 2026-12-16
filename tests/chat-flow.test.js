const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const moment = require("moment-timezone")

const ChatController = require("../src/bot/controllers/ChatController")
const SessionModel = require("../src/bot/models/SessionModel")
const BookingRepository = require("../src/bot/models/BookingRepository")

function createHarness(t, nowIso = "2026-06-22T10:30:00-03:00") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "barber-flow-"))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))

  const sent = []
  const client = {
    async sendMessage(to, body) {
      sent.push({ to, body })
    },
  }

  const sessionModel = new SessionModel({ autoStartCleanup: false })
  const bookingRepository = new BookingRepository({
    baseDir: dir,
    filePath: path.join(dir, "bookings.json"),
  })

  const controller = new ChatController(client, {
    sessionModel,
    bookingRepository,
    typingFn: async () => {},
    nowProvider: () => moment.tz(nowIso, "America/Sao_Paulo"),
  })

  const makeMsg = (from, body, extra = {}) => ({
    from,
    body,
    fromMe: false,
    async getChat() {
      return { isGroup: Boolean(extra.isGroup), sendStateTyping: async () => {} }
    },
    ...extra,
  })

  return { controller, sent, sessionModel, bookingRepository, makeMsg }
}

test("ChatController ignores fromMe, groups, and status@broadcast", async (t) => {
  const { controller, sent, makeMsg } = createHarness(t)

  await controller.handleMessage(makeMsg("5511999990001@c.us", "oi", { fromMe: true }))
  await controller.handleMessage(makeMsg("status@broadcast", "oi"))
  await controller.handleMessage(makeMsg("12345@g.us", "oi"))
  await controller.handleMessage(makeMsg("5511999990001@c.us", "oi", { isGroup: true }))

  assert.equal(sent.length, 0)
})

test("ChatController processes concurrent messages sequentially without losing queue", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "barber-queue-"))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))

  const sent = []
  const client = {
    async sendMessage(to, body) {
      sent.push({ to, body })
    },
  }
  const controller = new ChatController(client, {
    sessionModel: new SessionModel({ autoStartCleanup: false }),
    bookingRepository: new BookingRepository({
      baseDir: dir,
      filePath: path.join(dir, "bookings.json"),
    }),
    typingFn: async () => new Promise((r) => setTimeout(r, 15)),
  })

  let resolveChat
  const slowChatPromise = new Promise((res) => {
    resolveChat = () => res({ isGroup: false })
  })
  const slowMsg = {
    from: "5511999990001@c.us",
    body: "oi",
    fromMe: false,
    getChat: () => slowChatPromise,
  }
  const fastMsg = {
    from: "5511999990001@c.us",
    body: "1",
    fromMe: false,
    getChat: async () => ({ isGroup: false }),
  }

  const p1 = controller.handleMessage(slowMsg)
  const p2 = controller.handleMessage(fastMsg)
  resolveChat()
  await Promise.all([p1, p2])

  assert.equal(sent.length, 2)
  assert.match(sent[0].body, /Menu Principal/)
  assert.match(sent[1].body, /Nossos Serviços/)
})

test("Option 2 transitions to service selection so typing 1 chooses Corte Normal", async (t) => {
  const { controller, sent, makeMsg } = createHarness(t)
  const user = "5511999990001@c.us"

  await controller.handleMessage(makeMsg(user, "menu"))
  await controller.handleMessage(makeMsg(user, "2"))
  await controller.handleMessage(makeMsg(user, "1"))

  assert.match(sent[1].body, /Nossos Serviços/)
  assert.match(sent[2].body, /Escolha o Barbeiro/)
})

test("Full booking flow validates dates, Saturday hours, today past hours, and persists booking", async (t) => {
  // Monday 2026-06-22 at 10:30 America/Sao_Paulo
  const { controller, sent, bookingRepository, makeMsg } = createHarness(
    t,
    "2026-06-22T10:30:00-03:00"
  )
  const user = "5511999990001@c.us"

  await controller.handleMessage(makeMsg(user, "oi"))
  await controller.handleMessage(makeMsg(user, "1")) // Agendar
  await controller.handleMessage(makeMsg(user, "1")) // Corte Normal
  await controller.handleMessage(makeMsg(user, "1")) // Carlos

  // Past date
  await controller.handleMessage(makeMsg(user, "21/06/2026"))
  assert.match(sent.at(-1).body, /Data inválida ou passada/)

  // Sunday (2026-06-28 is Sunday)
  await controller.handleMessage(makeMsg(user, "28/06/2026"))
  assert.match(sent.at(-1).body, /Não abrimos aos domingos/)

  // Saturday (2026-06-27 is Saturday: 18:00 should not be offered)
  await controller.handleMessage(makeMsg(user, "27/06/2026"))
  const saturdayMenu = sent.at(-1).body
  assert.doesNotMatch(saturdayMenu, /18:00/)
  assert.match(saturdayMenu, /17:00/)

  // Restart to test Today (22/06/2026 at 10:30 -> 09:00 and 10:00 already passed, 11:00 is #1)
  await controller.handleMessage(makeMsg(user, "menu"))
  await controller.handleMessage(makeMsg(user, "1"))
  await controller.handleMessage(makeMsg(user, "1"))
  await controller.handleMessage(makeMsg(user, "1"))
  await controller.handleMessage(makeMsg(user, "22/06/2026"))

  const todayMenu = sent.at(-1).body
  assert.doesNotMatch(todayMenu, /09:00/)
  assert.doesNotMatch(todayMenu, /10:00/)
  assert.match(todayMenu, /1️⃣ {2}11:00/)

  // Invalid partial numeric input
  await controller.handleMessage(makeMsg(user, "1abc"))
  assert.match(sent.at(-1).body, /Opção inválida/)

  // Select 11:00 and confirm
  await controller.handleMessage(makeMsg(user, "1"))
  assert.match(sent.at(-1).body, /Confirmar Agendamento/)
  assert.match(sent.at(-1).body, /11:00/)

  await controller.handleMessage(makeMsg(user, "1"))
  assert.match(sent.at(-1).body, /Agendamento confirmado/)

  const booked = await bookingRepository.getBookedTimes("Carlos", "22/06/2026")
  assert.deepEqual(booked, ["11:00"])

  // Another user booking Carlos on 22/06/2026 will not see 11:00
  const user2 = "5511999990002@c.us"
  await controller.handleMessage(makeMsg(user2, "oi"))
  await controller.handleMessage(makeMsg(user2, "1"))
  await controller.handleMessage(makeMsg(user2, "1"))
  await controller.handleMessage(makeMsg(user2, "1"))
  await controller.handleMessage(makeMsg(user2, "22/06/2026"))
  assert.doesNotMatch(sent.at(-1).body, /11:00/)
})

test("Cancel confirmation returns to menu without persisting booking", async (t) => {
  const { controller, sent, bookingRepository, makeMsg } = createHarness(
    t,
    "2026-06-22T08:00:00-03:00"
  )
  const user = "5511999990003@c.us"

  await controller.handleMessage(makeMsg(user, "oi"))
  await controller.handleMessage(makeMsg(user, "1"))
  await controller.handleMessage(makeMsg(user, "2"))
  await controller.handleMessage(makeMsg(user, "2"))
  await controller.handleMessage(makeMsg(user, "23/06/2026"))
  await controller.handleMessage(makeMsg(user, "1"))
  await controller.handleMessage(makeMsg(user, "2")) // Cancelar

  assert.match(sent.at(-1).body, /Agendamento cancelado/)
  const all = await bookingRepository.listBookings()
  assert.equal(all.length, 0)
})

test("BookingController handles SLOT_TAKEN race gracefully at confirmation", async (t) => {
  const { controller, sent, bookingRepository, makeMsg } = createHarness(
    t,
    "2026-06-22T08:00:00-03:00"
  )
  const userA = "5511999990010@c.us"
  const userB = "5511999990011@c.us"

  // Both users pick Carlos, 23/06/2026, 09:00 before either confirms
  for (const u of [userA, userB]) {
    await controller.handleMessage(makeMsg(u, "oi"))
    await controller.handleMessage(makeMsg(u, "1"))
    await controller.handleMessage(makeMsg(u, "1"))
    await controller.handleMessage(makeMsg(u, "1"))
    await controller.handleMessage(makeMsg(u, "23/06/2026"))
    await controller.handleMessage(makeMsg(u, "1")) // 09:00
  }

  await controller.handleMessage(makeMsg(userA, "1")) // A confirms first
  assert.match(sent.at(-1).body, /Agendamento confirmado/)

  await controller.handleMessage(makeMsg(userB, "1")) // B confirms second -> SLOT_TAKEN
  assert.match(sent.at(-1).body, /acabou de ser reservado/)
  assert.doesNotMatch(sent.at(-1).body, /09:00/)

  const booked = await bookingRepository.getBookedTimes("Carlos", "23/06/2026")
  assert.deepEqual(booked, ["09:00"])
})

test("Booking flow accepts natural dates like '18 12 2026' and '18 de dezembro'", async (t) => {
  const { controller, sent, bookingRepository, makeMsg } = createHarness(
    t,
    "2026-12-16T11:30:00-03:00"
  )
  const user1 = "5511999990021@c.us"
  const user2 = "5511999990022@c.us"

  // User 1 types "18 12 2026" (the exact case from melhoria.jpeg)
  await controller.handleMessage(makeMsg(user1, "oi"))
  await controller.handleMessage(makeMsg(user1, "1"))
  await controller.handleMessage(makeMsg(user1, "1"))
  await controller.handleMessage(makeMsg(user1, "1"))
  await controller.handleMessage(makeMsg(user1, "18 12 2026"))
  assert.match(sent.at(-1).body, /Horários Disponíveis/)

  await controller.handleMessage(makeMsg(user1, "1")) // 09:00
  assert.match(sent.at(-1).body, /18\/12\/2026/)
  await controller.handleMessage(makeMsg(user1, "1"))
  assert.match(sent.at(-1).body, /Agendamento confirmado/)

  // User 2 types "18 de dezembro" -> sees 09:00 already taken for Carlos on 18/12/2026
  await controller.handleMessage(makeMsg(user2, "oi"))
  await controller.handleMessage(makeMsg(user2, "1"))
  await controller.handleMessage(makeMsg(user2, "1"))
  await controller.handleMessage(makeMsg(user2, "1"))
  await controller.handleMessage(makeMsg(user2, "18 de dezembro"))
  assert.match(sent.at(-1).body, /Horários Disponíveis/)
  assert.doesNotMatch(sent.at(-1).body, /09:00/)

  const booked = await bookingRepository.getBookedTimes("Carlos", "18/12/2026")
  assert.deepEqual(booked, ["09:00"])
})

test("Natural language booking flow and 'voltar' navigation work end-to-end", async (t) => {
  const { controller, sent, bookingRepository, makeMsg } = createHarness(
    t,
    "2026-12-16T10:00:00-03:00"
  )
  const user1 = "5511999990031@c.us"
  const user2 = "5511999990032@c.us"

  // Conversational greeting without intent gets welcome menu instead of invalid option
  await controller.handleMessage(makeMsg(user1, "Olá, tudo bem?"))
  assert.match(sent.at(-1).body, /Menu Principal/)

  // Direct intent on first message jumps straight to service selection
  await controller.handleMessage(makeMsg(user2, "Oi, quero agendar um horário"))
  assert.match(sent.at(-1).body, /Nossos Serviços/)

  await controller.handleMessage(makeMsg(user2, "corte e barba"))
  assert.match(sent.at(-1).body, /Escolha o Barbeiro/)

  await controller.handleMessage(makeMsg(user2, "com o Tiago"))
  assert.match(sent.at(-1).body, /Qual a data desejada/)

  // Step back to barber and re-select Matheus
  await controller.handleMessage(makeMsg(user2, "voltar"))
  assert.match(sent.at(-1).body, /Escolha o Barbeiro/)

  await controller.handleMessage(makeMsg(user2, "Matheus"))
  await controller.handleMessage(makeMsg(user2, "18 de dezembro"))
  assert.match(sent.at(-1).body, /Horários Disponíveis/)

  await controller.handleMessage(makeMsg(user2, "14h"))
  assert.match(sent.at(-1).body, /Confirmar Agendamento/)
  assert.match(sent.at(-1).body, /Corte e Barba/)
  assert.match(sent.at(-1).body, /Matheus/)
  assert.match(sent.at(-1).body, /18\/12\/2026/)
  assert.match(sent.at(-1).body, /14:00/)

  await controller.handleMessage(makeMsg(user2, "sim!"))
  assert.match(sent.at(-1).body, /Agendamento confirmado/)

  const booked = await bookingRepository.getBookedTimes("Matheus", "18/12/2026")
  assert.deepEqual(booked, ["14:00"])
})
