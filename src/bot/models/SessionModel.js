const config = require("../../config/barbershop")

class SessionModel {
  /**
   * Gerencia sessões de atendimento em memória com expiração por TTL.
   */
  constructor({
    ttlMs = config.SESSION_TTL_MS,
    cleanupIntervalMs = config.SESSION_CLEANUP_INTERVAL_MS,
    autoStartCleanup = true,
    nowFn = () => Date.now(),
  } = {}) {
    this.sessions = {}
    this.ttl = ttlMs
    this.nowFn = nowFn
    this._cleanupTimer = null

    if (autoStartCleanup && typeof setInterval !== "undefined") {
      this._cleanupTimer = setInterval(
        () => this.cleanup(),
        cleanupIntervalMs
      )
      if (typeof this._cleanupTimer.unref === "function") {
        this._cleanupTimer.unref()
      }
    }
  }

  get(number) {
    const now = this.nowFn()
    if (!this.sessions[number]) {
      this.reset(number)
    } else {
      this.sessions[number].lastAccess = now
    }
    return this.sessions[number]
  }

  reset(number) {
    this.sessions[number] = {
      step: "start",
      lastAccess: this.nowFn(),
      data: {
        service: null,
        barber: null,
        date: null,
        time: null,
        availableTimes: [],
      },
    }
  }

  setStep(number, step) {
    const session = this.get(number)
    session.step = step
    session.lastAccess = this.nowFn()
  }

  setData(number, key, value) {
    const session = this.get(number)
    session.data[key] = value
    session.lastAccess = this.nowFn()
  }

  cleanup() {
    const now = this.nowFn()
    let count = 0
    for (const [number, session] of Object.entries(this.sessions)) {
      if (now - session.lastAccess > this.ttl) {
        delete this.sessions[number]
        count++
      }
    }
    if (count > 0) {
      console.log(
        `🧹 Limpeza de sessões concluída: ${count} sessão(ões) inativa(s) removida(s) da memória.`
      )
    }
    return count
  }

  stopCleanup() {
    if (this._cleanupTimer) {
      clearInterval(this._cleanupTimer)
      this._cleanupTimer = null
    }
  }
}

module.exports = SessionModel
