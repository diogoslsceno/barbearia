const path = require("path")

const ROOT_DIR = path.resolve(__dirname, "../..")

const DEFAULT_BOOKINGS_FILE = path.join(ROOT_DIR, "data/bookings.json")

function resolveBookingsFile() {
  const configured = process.env.BOOKINGS_FILE
  if (!configured) return DEFAULT_BOOKINGS_FILE
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(ROOT_DIR, configured)
}

const WEEKDAY_HOURS = [
  "09:00",
  "10:00",
  "11:00",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
  "17:00",
  "18:00",
]

const SATURDAY_HOURS = [
  "09:00",
  "10:00",
  "11:00",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
  "17:00",
]

const parsedTtlMs = Number(process.env.BARBER_SESSION_TTL_MS)
const SESSION_TTL_MS =
  Number.isFinite(parsedTtlMs) && parsedTtlMs > 0
    ? parsedTtlMs
    : 30 * 60 * 1000
const BOOKINGS_FILE = resolveBookingsFile()

module.exports = {
  ROOT_DIR,
  NAME: process.env.BARBER_NAME || "Dio Barber",
  WHATSAPP_NUMBER: process.env.BARBER_WHATSAPP_NUMBER || "5511000000000",
  TIMEZONE: process.env.BARBER_TIMEZONE || "America/Sao_Paulo",
  SESSION_TTL_MS,
  SESSION_CLEANUP_INTERVAL_MS: 10 * 60 * 1000,
  AUTH_DIR: path.join(ROOT_DIR, ".baileys_auth"),
  QR_FILE: path.join(ROOT_DIR, ".baileys_cache/qrcode.png"),
  DATA_DIR: path.join(ROOT_DIR, "data"),
  BOOKINGS_BASE_DIR: process.env.BOOKINGS_FILE
    ? path.dirname(BOOKINGS_FILE)
    : path.join(ROOT_DIR, "data"),
  BOOKINGS_FILE,
  SERVICOS: {
    1: { nome: "Corte Normal", preco: "R$ 45,00", duracao: "30 min" },
    2: { nome: "Barba Completa", preco: "R$ 35,00", duracao: "25 min" },
    3: { nome: "Corte e Barba", preco: "R$ 85,00", duracao: "50 min" },
  },
  BARBEIROS: {
    1: "Carlos",
    2: "Tiago",
    3: "Matheus",
  },
  WEEKDAY_HOURS,
  SATURDAY_HOURS,
  LOCALIZACAO: {
    endereco: "Rua das Tesouras, 123 — Centro",
    horarios: [
      "🕐 *Seg a Sex:* 09:00 às 19:00",
      "🕐 *Sábado:*    09:00 às 17:00",
      "❌ *Domingo:*   Fechado",
    ],
  },
}
