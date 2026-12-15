const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const BookingRepository = require("../src/bot/models/BookingRepository")

function createTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "barber-repo-"))
}

test("BookingRepository persists bookings atomically and lists booked times", async (t) => {
  const dir = createTempDir()
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))

  const filePath = path.join(dir, "bookings.json")
  const repo = new BookingRepository({ baseDir: dir, filePath })

  const booking = await repo.createBooking({
    customerNumber: "5511999990001@c.us",
    service: { nome: "Corte Normal", preco: "R$ 45,00", duracao: "30 min" },
    barber: "Carlos",
    date: "25/06/2026",
    time: "10:00",
  })

  assert.ok(booking.id)
  assert.equal(fs.existsSync(filePath), true)

  // Reinstantiate repository to ensure persistence from disk
  const repoReloaded = new BookingRepository({ baseDir: dir, filePath })
  const booked = await repoReloaded.getBookedTimes("Carlos", "25/06/2026")
  assert.deepEqual(booked, ["10:00"])

  const all = await repoReloaded.listBookings()
  assert.equal(all.length, 1)
  assert.equal(all[0].barber, "Carlos")
})

test("BookingRepository prevents concurrent double-booking for the same slot", async (t) => {
  const dir = createTempDir()
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))

  const filePath = path.join(dir, "bookings.json")
  const repo = new BookingRepository({ baseDir: dir, filePath })

  const payloadA = {
    customerNumber: "5511999990001@c.us",
    service: { nome: "Corte Normal", preco: "R$ 45,00", duracao: "30 min" },
    barber: "Tiago",
    date: "26/06/2026",
    time: "14:00",
  }
  const payloadB = {
    ...payloadA,
    customerNumber: "5511999990002@c.us",
  }

  const results = await Promise.allSettled([
    repo.createBooking(payloadA),
    repo.createBooking(payloadB),
  ])

  const fulfilled = results.filter((r) => r.status === "fulfilled")
  const rejected = results.filter((r) => r.status === "rejected")

  assert.equal(fulfilled.length, 1)
  assert.equal(rejected.length, 1)
  assert.equal(rejected[0].reason.code, "SLOT_TAKEN")
})

test("BookingRepository blocks path traversal outside baseDir", (t) => {
  const dir = createTempDir()
  const outsideDir = createTempDir()
  t.after(() => {
    fs.rmSync(dir, { recursive: true, force: true })
    fs.rmSync(outsideDir, { recursive: true, force: true })
  })

  assert.throws(
    () =>
      new BookingRepository({
        baseDir: dir,
        filePath: path.join(outsideDir, "escape.json"),
      }),
    /fora do diretório permitido/i
  )
})

test("BookingRepository rejects corrupted JSON and missing required fields", async (t) => {
  const dir = createTempDir()
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))

  const filePath = path.join(dir, "bookings.json")
  const repo = new BookingRepository({ baseDir: dir, filePath })

  await assert.rejects(
    () =>
      repo.createBooking({
        customerNumber: "5511999990001@c.us",
        service: null,
        barber: "Carlos",
        date: "26/06/2026",
        time: "10:00",
      }),
    /Dados obrigatórios ausentes/
  )

  fs.writeFileSync(filePath, "{invalid-json", "utf8")
  await assert.rejects(() => repo.listBookings(), /corrompido/i)
})
