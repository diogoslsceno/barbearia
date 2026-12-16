function normalizeInput(text) {
  return String(text || "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
}

function stripDecorators(text) {
  return normalizeInput(text)
    .replace(/[\uFE0F\u20E3]/g, "")
    .replace(/[!?.…,:;]+$/g, "")
    .trim()
}

/**
 * Extrai número de opção aceitando formatos como "1", "1.", "1)", "1️⃣" ou "opção 1".
 */
function parseOptionNumber(text) {
  const cleaned = normalizeInput(text).replace(/[\uFE0F\u20E3]/g, "")
  const match = cleaned.match(
    /^(?:(?:opcao|op|numero|nro|n)\s*)?(\d+)[.)]?$/
  )
  return match ? match[1] : null
}

function isGreetingOrMenu(text) {
  const cleaned = stripDecorators(text)
  return /^(menu|oi|ola|oie|opa|eai|e ai|bom dia|boa tarde|boa noite|inicio|start|0)$/.test(
    cleaned
  )
}

function isConversationalGreeting(text) {
  const cleaned = stripDecorators(text)
  return /^(oi|ola|oie|opa|eai|e ai|bom dia|boa tarde|boa noite)\b/.test(
    cleaned
  )
}

function isBackCommand(text) {
  const cleaned = stripDecorators(text)
  return /^(voltar|volta|anterior|corrigir)$/.test(cleaned)
}

/**
 * Identifica a intenção no Menu Principal por número ou linguagem natural.
 * Retorna "1" | "2" | "3" | "4" | null.
 */
function resolveMainMenuOption(text) {
  const num = parseOptionNumber(text)
  if (num && ["1", "2", "3", "4"].includes(num)) {
    return num
  }

  const cleaned = stripDecorators(text)
  if (!cleaned) return null

  if (/\b(agendar|agendamento|marcar|reservar|horario)\b/.test(cleaned)) {
    // Diferencia "horário de funcionamento" (4) de "marcar horário" (1)
    if (
      /\b(funcionamento|abre|fecha|localizacao|endereco|onde fica)\b/.test(
        cleaned
      )
    ) {
      return "4"
    }
    return "1"
  }
  if (/\b(servicos?|precos?|valores?|valor|tabela|quanto custa)\b/.test(cleaned)) {
    return "2"
  }
  if (/\b(atendente|humano|pessoa|falar com alguem|suporte|ajuda)\b/.test(cleaned)) {
    return "3"
  }
  if (
    /\b(localizacao|endereco|onde fica|mapa|funcionamento|abre|fecha)\b/.test(
      cleaned
    )
  ) {
    return "4"
  }

  return null
}

/**
 * Seleciona o serviço por número, nome exato ou palavras-chave.
 */
function resolveServiceChoice(text, servicesMap) {
  const num = parseOptionNumber(text)
  if (num && servicesMap[num]) {
    return servicesMap[num]
  }

  const cleaned = stripDecorators(text)
  if (!cleaned) return null

  const entries = Object.values(servicesMap)
  const exact = entries.find((s) => normalizeInput(s.nome) === cleaned)
  if (exact) return exact

  const hasCorte = /\b(corte|cortar|cabelo)\b/.test(cleaned)
  const hasBarba = /\bbarba\b/.test(cleaned)

  if (
    (hasCorte && hasBarba) ||
    /\b(os dois|ambos|combo|completo)\b/.test(cleaned)
  ) {
    return (
      entries.find((s) => {
        const name = normalizeInput(s.nome)
        return name.includes("corte") && name.includes("barba")
      }) || null
    )
  }

  if (hasBarba) {
    return (
      entries.find((s) => normalizeInput(s.nome).includes("barba")) || null
    )
  }

  if (hasCorte) {
    return (
      entries.find((s) => normalizeInput(s.nome).includes("corte")) || null
    )
  }

  return null
}

/**
 * Seleciona o barbeiro por número ou pelo nome presente na mensagem.
 */
function resolveBarberChoice(text, barbersMap) {
  const num = parseOptionNumber(text)
  if (num && barbersMap[num]) {
    return barbersMap[num]
  }

  const cleaned = stripDecorators(text)
  if (!cleaned) return null

  for (const name of Object.values(barbersMap)) {
    const normalizedName = normalizeInput(name)
    const regex = new RegExp(`\\b${normalizedName}\\b`)
    if (regex.test(cleaned)) {
      return name
    }
  }

  return null
}

/**
 * Seleciona o horário pelo índice da lista ("1", "2"...) ou pelo horário escrito ("14:00", "14h", "às 14").
 */
function resolveTimeChoice(text, availableTimes) {
  if (!Array.isArray(availableTimes) || availableTimes.length === 0) {
    return null
  }

  const num = parseOptionNumber(text)
  if (num) {
    const idx = Number(num) - 1
    if (idx >= 0 && idx < availableTimes.length) {
      return availableTimes[idx]
    }
  }

  const cleaned = stripDecorators(text)
  const match = cleaned.match(
    /^(?:(?:as|para as|pro|no|horario)\s+)?(\d{1,2})(?:[:h.](\d{2})|\s*h(?:oras?)?)?$/
  )
  if (!match) return null

  const hour = Number(match[1])
  const minute = match[2] ? Number(match[2]) : 0
  if (hour > 23 || minute > 59) return null

  const formatted = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`
  return availableTimes.includes(formatted) ? formatted : null
}

/**
 * Interpreta confirmação ("1", "sim", "ok", "confirmo") ou cancelamento ("2", "não", "cancelar").
 */
function resolveConfirmationChoice(text) {
  const num = parseOptionNumber(text)
  if (num === "1") return "confirm"
  if (num === "2") return "cancel"

  const cleaned = stripDecorators(text)
  if (
    /^(sim|s|ok|okay|beleza|blz|fechado|confirmo|confirmar|confirmado|pode|pode ser|isso|claro|com certeza)$/.test(
      cleaned
    )
  ) {
    return "confirm"
  }
  if (
    /^(nao|n|cancelar|cancela|cancelado|desisto|mudar|errado)$/.test(cleaned)
  ) {
    return "cancel"
  }

  return null
}

module.exports = {
  normalizeInput,
  parseOptionNumber,
  isGreetingOrMenu,
  isConversationalGreeting,
  isBackCommand,
  resolveMainMenuOption,
  resolveServiceChoice,
  resolveBarberChoice,
  resolveTimeChoice,
  resolveConfirmationChoice,
}
