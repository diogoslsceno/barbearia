const crypto = require("crypto")
const fs = require("fs")
const path = require("path")
const config = require("../../config/barbershop")

function isWithinDirectory(realBaseDir, candidatePath) {
  const relative = path.relative(realBaseDir, candidatePath)
  return (
    relative !== "" &&
    !relative.startsWith("..") &&
    !path.isAbsolute(relative)
  )
}

function resolveExistingAncestorRealpath(targetPath) {
  const missingSegments = []
  let current = path.resolve(targetPath)

  while (!fs.existsSync(current)) {
    const parent = path.dirname(current)
    if (parent === current) break
    missingSegments.unshift(path.basename(current))
    current = parent
  }

  const realExisting = fs.realpathSync(current)
  return path.join(realExisting, ...missingSegments)
}

class BookingRepository {
  /**
   * Repositório local em JSON com escrita atômica (temp + fsync + chmod + rename),
   * trava sequencial contra corrida e validação de limites de diretório.
   */
  constructor({
    baseDir = config.BOOKINGS_BASE_DIR,
    filePath = config.BOOKINGS_FILE,
  } = {}) {
    fs.mkdirSync(baseDir, { recursive: true })
    this.baseDir = fs.realpathSync(baseDir)
    this.filePath = resolveExistingAncestorRealpath(filePath)

    if (!isWithinDirectory(this.baseDir, this.filePath)) {
      throw new Error(
        `Caminho de persistência fora do diretório permitido: ${this.filePath}`
      )
    }

    this._writeChain = Promise.resolve()
  }

  _readStoreSync() {
    if (!fs.existsSync(this.filePath)) {
      return { version: 1, bookings: [] }
    }
    const raw = fs.readFileSync(this.filePath, "utf8").trim()
    if (!raw) {
      return { version: 1, bookings: [] }
    }
    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch (err) {
      throw new Error(
        `Arquivo de agendamentos corrompido (${this.filePath}): ${err.message}`
      )
    }
    return {
      version: parsed.version || 1,
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
    }
  }

  _writeStoreAtomicSync(store) {
    const dir = path.dirname(this.filePath)
    fs.mkdirSync(dir, { recursive: true })

    const tmpName = `.${path.basename(this.filePath)}.${process.pid}.${crypto.randomUUID()}.tmp`
    const tmpPath = path.join(dir, tmpName)
    const payload = JSON.stringify(store, null, 2) + "\n"

    let fd
    try {
      fd = fs.openSync(tmpPath, "w", 0o644)
      fs.writeFileSync(fd, payload, "utf8")
      fs.fsyncSync(fd)
      fs.closeSync(fd)
      fd = undefined

      fs.chmodSync(tmpPath, 0o644)
      fs.renameSync(tmpPath, this.filePath)
    } catch (err) {
      if (fd !== undefined) {
        try {
          fs.closeSync(fd)
        } catch {
          // ignore close error on rollback
        }
      }
      if (fs.existsSync(tmpPath)) {
        fs.rmSync(tmpPath, { force: true })
      }
      throw err
    }
  }

  _enqueueWrite(task) {
    const next = this._writeChain.then(task, task)
    this._writeChain = next.catch(() => {})
    return next
  }

  async listBookings() {
    await this._writeChain
    return this._readStoreSync().bookings
  }

  async getBookedTimes(barber, date) {
    const bookings = await this.listBookings()
    return bookings
      .filter((b) => b.barber === barber && b.date === date)
      .map((b) => b.time)
  }

  async isSlotAvailable({ barber, date, time }) {
    const booked = await this.getBookedTimes(barber, date)
    return !booked.includes(time)
  }

  async createBooking({ customerNumber, service, barber, date, time }) {
    if (!customerNumber || !barber || !date || !time || !service?.nome) {
      throw new Error(
        "Dados obrigatórios ausentes para criar o agendamento."
      )
    }

    return this._enqueueWrite(() => {
      const store = this._readStoreSync()
      const alreadyTaken = store.bookings.some(
        (b) => b.barber === barber && b.date === date && b.time === time
      )

      if (alreadyTaken) {
        const err = new Error(
          `Horário ${time} em ${date} com ${barber} já está ocupado.`
        )
        err.code = "SLOT_TAKEN"
        throw err
      }

      const booking = {
        id: crypto.randomUUID(),
        customerNumber,
        service: {
          nome: service.nome,
          preco: service.preco,
          duracao: service.duracao,
        },
        barber,
        date,
        time,
        createdAt: new Date().toISOString(),
      }

      store.bookings.push(booking)
      this._writeStoreAtomicSync(store)
      return booking
    })
  }
}

module.exports = BookingRepository
