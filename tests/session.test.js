const test = require("node:test")
const assert = require("node:assert/strict")
const SessionModel = require("../src/bot/models/SessionModel")

test("SessionModel initializes default session and updates step/data", () => {
  const store = new SessionModel({ autoStartCleanup: false })
  const session = store.get("5511999999999@c.us")

  assert.equal(session.step, "start")
  assert.deepEqual(session.data, {
    service: null,
    barber: null,
    date: null,
    time: null,
    availableTimes: [],
  })

  store.setStep("5511999999999@c.us", "menu")
  store.setData("5511999999999@c.us", "barber", "Carlos")

  const updated = store.get("5511999999999@c.us")
  assert.equal(updated.step, "menu")
  assert.equal(updated.data.barber, "Carlos")

  store.reset("5511999999999@c.us")
  const reset = store.get("5511999999999@c.us")
  assert.equal(reset.step, "start")
  assert.equal(reset.data.barber, null)
})

test("SessionModel removes expired sessions on cleanup", () => {
  let fakeNow = 1_000_000
  const store = new SessionModel({
    ttlMs: 1_000,
    autoStartCleanup: false,
    nowFn: () => fakeNow,
  })

  store.setStep("user1@c.us", "menu")
  fakeNow += 500
  store.setStep("user2@c.us", "menu")
  fakeNow += 600 // user1 expired (1100ms > 1000ms), user2 active (600ms <= 1000ms)

  const removed = store.cleanup()
  assert.equal(removed, 1)
  assert.equal(Boolean(store.sessions["user1@c.us"]), false)
  assert.equal(Boolean(store.sessions["user2@c.us"]), true)
})
