const BarberBot = require("./src/bot/index")

const bot = new BarberBot()

process.on("unhandledRejection", (reason) => {
  console.error("💥 Rejeição Não Tratada em Promessa:", reason)
})

process.on("uncaughtException", async (error) => {
  console.error("💥 Exceção Não Capturada:", error)
  await bot.shutdown().catch(() => {})
  process.exit(1)
})

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    console.log(`\n🛑 Recebido ${signal}, encerrando bot com segurança...`)
    await bot.shutdown().catch(() => {})
    process.exit(0)
  })
}

bot.initialize().catch(async (err) => {
  console.error("❌ Falha ao iniciar o bot:", err)
  await bot.shutdown().catch(() => {})
  process.exit(1)
})
