const DataModel = require("../models/DataModel")
const config = require("../../config/barbershop")
const { getSaudacao } = require("../../shared/utils")

function formatOptionNumber(index) {
  return index <= 9 ? `${index}️⃣` : `${index}.`
}

class BotView {
  static menuPrincipal() {
    return (
      "━━━━━━━━━━━━━━━━━━━━━━\n" +
      `✂️  *${config.NAME.toUpperCase()}* — Menu Principal\n` +
      "━━━━━━━━━━━━━━━━━━━━━━\n\n" +
      "1️⃣  Agendar horário\n" +
      "2️⃣  Ver serviços e preços\n" +
      "3️⃣  Falar com atendente\n" +
      "4️⃣  Localização e horários\n\n" +
      "_Digite o número da opção desejada._"
    )
  }

  static menuServicos() {
    let txt =
      "━━━━━━━━━━━━━━━━━━━━━━\n✂️  *Nossos Serviços*\n━━━━━━━━━━━━━━━━━━━━━━\n\n"
    for (const [k, s] of Object.entries(DataModel.SERVICOS)) {
      txt += `${k}️⃣  *${s.nome}*\n    💰 ${s.preco}  |  ⏱ ${s.duracao}\n\n`
    }
    txt += "_Digite o número para agendar ou *menu* para voltar._"
    return txt
  }

  static menuBarbeiros() {
    let txt =
      "━━━━━━━━━━━━━━━━━━━━━━\n💈  *Escolha o Barbeiro*\n━━━━━━━━━━━━━━━━━━━━━━\n\n"
    for (const [k, nome] of Object.entries(DataModel.BARBEIROS)) {
      txt += `${k}️⃣  ${nome}\n`
    }
    txt += "\n_Digite o número do barbeiro._"
    return txt
  }

  static menuHorarios(horarios = DataModel.HORARIOS) {
    let txt =
      "━━━━━━━━━━━━━━━━━━━━━━\n🕐  *Horários Disponíveis*\n━━━━━━━━━━━━━━━━━━━━━━\n\n"
    horarios.forEach((h, i) => {
      txt += `${formatOptionNumber(i + 1)}  ${h}\n`
    })
    txt += "\n_Digite o número ou o horário desejado (ex: 1 ou 14:00)._"
    return txt
  }

  static solicitarData() {
    return (
      "🗓  *Qual a data desejada?*\n\n" +
      "Você pode digitar a data ou escrever normalmente:\n" +
      "• _18/12/2026_ ou _18 12 2026_\n" +
      "• _18 de dezembro_ ou _18/12_\n" +
      "• _hoje_, _amanhã_ ou _sexta_"
    )
  }

  static erroDataInvalidaOuPassada() {
    return "⚠️  Data inválida ou passada. Digite uma data futura (ex: *18/12/2026* ou *18 de dezembro*)."
  }

  static erroDomingoFechado() {
    return "⚠️  Não abrimos aos domingos. Escolha outro dia. 😊"
  }

  static erroFormatoData() {
    return (
      "⚠️  Não entendi a data.\n\n" +
      "Você pode escrever assim:\n" +
      "• _18/12/2026_ ou _18 12 2026_\n" +
      "• _18 de dezembro_ ou _18/12_\n" +
      "• _hoje_, _amanhã_ ou dia da semana"
    )
  }

  static erroSemHorariosDisponiveis(date, barber) {
    return (
      `⚠️  Não há horários disponíveis em *${date}* com *${barber}*.\n\n` +
      "Por favor, escolha outra data no formato *DD/MM/YYYY* ou digite *menu* para voltar."
    )
  }

  static erroHorarioOcupado(horariosDisponiveis) {
    if (!horariosDisponiveis || horariosDisponiveis.length === 0) {
      return "⚠️  Esse horário acabou de ser reservado e não há mais vagas neste dia. Digite outra data (*DD/MM/YYYY*) ou *menu*."
    }
    return (
      "⚠️  Esse horário acabou de ser reservado por outro cliente.\n\n" +
      this.menuHorarios(horariosDisponiveis)
    )
  }

  static resumoAgendamento(data) {
    return (
      "━━━━━━━━━━━━━━━━━━━━━━\n" +
      "✅  *Confirmar Agendamento*\n" +
      "━━━━━━━━━━━━━━━━━━━━━━\n\n" +
      `✂️  Serviço:   *${data.service.nome}*\n` +
      `💈  Barbeiro:  *${data.barber}*\n` +
      `🗓  Data:      *${data.date}*\n` +
      `🕐  Horário:   *${data.time}*\n` +
      `💰  Valor:     *${data.service.preco}*\n\n` +
      "Digite *1* (ou *sim*) para confirmar ou *2* (ou *cancelar*) para cancelar."
    )
  }

  static agendamentoConfirmado(data) {
    return (
      "✅  *Agendamento confirmado!*\n\n" +
      `✂️  ${data.service.nome}\n` +
      `💈  ${data.barber}\n` +
      `🗓  ${data.date} às ${data.time}\n\n` +
      "Te esperamos! Qualquer dúvida é só chamar. ✂️\n\n" +
      "_Digite *menu* para voltar ao início._"
    )
  }

  static agendamentoCancelado() {
    return "❌ Agendamento cancelado.\n\n" + this.menuPrincipal()
  }

  static instrucaoConfirmacao() {
    return "Digite *1* (ou *sim*) para confirmar ou *2* (ou *cancelar*) para cancelar."
  }

  static atendimentoHumano() {
    return "📞 *Atendimento Humano*\n\nUm de nossos atendentes vai entrar em contato em instantes.\n\nEnquanto isso, pode digitar *menu* para voltar ao início. 😊"
  }

  static mensagemBoasVindas(now) {
    return `${getSaudacao(now)}! 👋 Bem-vindo à *${config.NAME}*.\n\n${this.menuPrincipal()}`
  }

  static localizacaoEHorarios() {
    const loc = DataModel.LOCALIZACAO
    return (
      "📍 *Localização & Horários*\n\n" +
      `🗺  ${loc.endereco}\n\n` +
      loc.horarios.join("\n") +
      "\n\n_Digite *menu* para voltar._"
    )
  }

  static erroOpcaoInvalida() {
    return "⚠️ Opção inválida. Por favor, tente novamente ou digite *menu*."
  }
}

module.exports = BotView
