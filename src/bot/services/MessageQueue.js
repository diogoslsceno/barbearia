class MessageQueue {
  /**
   * Fila sequencial por chave (telefone) para evitar condições de corrida
   * entre mensagens concorrentes de um mesmo cliente.
   */
  constructor({ onError } = {}) {
    this.queues = new Map()
    this.onError =
      onError ||
      ((key, err) =>
        console.error(`❌ Erro ao processar mensagem na fila de ${key}:`, err))
  }

  enqueue(key, taskFn) {
    const previous = this.queues.get(key) || Promise.resolve()
    const current = previous
      .then(() => taskFn())
      .catch((err) => {
        this.onError(key, err)
      })
      .finally(() => {
        if (this.queues.get(key) === current) {
          this.queues.delete(key)
        }
      })

    this.queues.set(key, current)
    return current
  }
}

module.exports = MessageQueue
