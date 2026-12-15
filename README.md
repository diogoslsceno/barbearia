# ✂️ BarberBot — Sistema de Barbearia

Sistema para barbearias com **Landing Page**, **Página de Cadastro** e **Chatbot de Agendamento Automático via WhatsApp**, com persistência local dos horários reservados.

---

## 📋 Pré-requisitos

Antes de começar, você só precisa ter instalado na sua máquina (ou servidor):

- **Node.js 20+** (testado com Node `v24`) e **npm**
- Um número de WhatsApp ativo no celular para conectar via QR Code (para testar em produção, o ideal é usar um segundo aparelho ou WhatsApp Business; nunca envie mensagens do mesmo número para testar o bot, pois `fromMe` é ignorado para evitar loops)

> **Zero navegador:** o bot utiliza [`@whiskeysockets/baileys`](https://github.com/WhiskeySockets/Baileys) via WebSocket direto em Node.js — **não precisa instalar Chrome, Chromium ou Puppeteer**.

---

## ⚙️ Instalação e Configuração (Passo a Passo)

### 1. Instale as dependências

No diretório raiz do projeto, execute:

```bash
npm install
```

### 2. Configure as variáveis de ambiente (opcional)

Copie o arquivo de exemplo caso queira personalizar nome, telefone, fuso horário ou arquivo de agendamentos sem editar código:

```bash
cp .env.example .env
```

Campos disponíveis no `.env`:

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `BARBER_NAME` | `Dio Barber` | Nome exibido nas mensagens do bot |
| `BARBER_WHATSAPP_NUMBER` | `5511000000000` | Número de referência da barbearia |
| `BARBER_TIMEZONE` | `America/Sao_Paulo` | Fuso horário usado em saudações e datas |
| `BARBER_SESSION_TTL_MS` | `1800000` | Tempo de expiração da conversa inativa (30 min) |
| `BOOKINGS_FILE` | `data/bookings.json` | Caminho do arquivo local de agendamentos |

> **Importante:** para personalizar **serviços, preços, barbeiros, endereço e horários**, edite diretamente o arquivo [`src/config/barbershop.js`](src/config/barbershop.js). Para atualizar o link do botão WhatsApp e o mapa da Landing Page, edite [`src/web/index.html`](src/web/index.html).

---

## ▶️ Como Rodar o Bot no Dia a Dia

### 1. Inicie o bot

```bash
npm start
```

*(O script já carrega o `.env` automaticamente se ele existir.)*

### 2. Conecte o WhatsApp

Na primeira execução (ou após um logout):

1. Um **QR Code** aparecerá no terminal e também será salvo temporariamente em `.baileys_cache/qrcode.png` (útil caso rode em servidor/VPS sem terminal interativo).
2. No celular que será o número da barbearia, abra o **WhatsApp → Aparelhos conectados → Conectar aparelho** e escaneie o QR Code.
3. Quando aparecer `✅ WhatsApp conectado! Bot da Barber (Baileys) rodando.`, o arquivo temporário `qrcode.png` é apagado automaticamente e as credenciais ficam salvas em `.baileys_auth/` (você não precisará escanear novamente ao reiniciar o bot).

### 3. Como funciona para o cliente no WhatsApp

Quando um cliente envia `oi`, `olá`, `menu`, `bom dia`, `boa tarde`, `boa noite`, `0` ou `start`:

1. O bot responde com a saudação do horário e o **Menu Principal**:
   - `1` — **Agendar horário** (Serviço → Barbeiro → Data `DD/MM/YYYY` → Horário livre → Confirmação)
   - `2` — **Ver serviços e preços** (exibe o catálogo e já permite digitar o número do serviço para agendar)
   - `3` — **Falar com atendente** (avisa que um atendente assumirá o contato)
   - `4` — **Localização e horários**
2. Na escolha de data e horário:
   - Datas passadas e domingos são recusados automaticamente.
   - Sábados oferecem horários até `17:00` (sem `18:00`).
   - Se a data escolhida for **hoje**, horários que já passaram no relógio de Brasília não aparecem.
   - Horários já reservados para aquele barbeiro naquela data são ocultados automaticamente.
3. Ao confirmar (`1`), o agendamento é gravado de forma atômica em `data/bookings.json`.

### 4. Como consultar ou cancelar agendamentos manualmente

Os agendamentos confirmados ficam salvos em formato JSON legível em `data/bookings.json`. Você pode abri-lo em qualquer editor de texto ou consultar pelo terminal:

```bash
cat data/bookings.json
```

Para liberar um horário manualmente (por exemplo, se o cliente desmarcou por telefone), basta remover o objeto correspondente da lista `"bookings"` em `data/bookings.json` (mantendo o JSON válido).

### 5. Como encerrar o bot com segurança

No terminal onde o bot está rodando, pressione `Ctrl + C`. O processo encerra a conexão WebSocket e remove arquivos temporários antes de sair.

---

## 🌐 Como Abrir a Landing Page e o Cadastro

O frontend em `src/web/` é estático (HTML, CSS e JavaScript puro) e não exige servidor de build para rodar:

- Você pode abrir `src/web/index.html` diretamente no navegador, **ou**
- Servir a raiz do projeto com qualquer servidor estático (para garantir que caminhos relativos de imagens e fontes funcionem como em produção), por exemplo usando Python ou Node:

```bash
python3 -m http.server 8080
```

Depois acesse no navegador:
- **Landing Page:** `http://localhost:8080/src/web/index.html`
- **Cadastro de Cliente:** `http://localhost:8080/src/web/cadastro.html`

> **Nota:** o formulário de cadastro valida campos, máscara de telefone, força de senha e aceite LGPD no navegador e armazena os cadastros localmente em `localStorage` (`barber:clients`), sem enviar senhas. Caso queira integrá-lo a um banco de dados futuro, basta conectar o evento `submit` em `src/web/cadastro.js` a uma API HTTP.

---

## 🧪 Como Rodar os Testes Automatizados

Mesmo sem um segundo aparelho para testar no WhatsApp real, você pode validar todo o fluxo do bot (fila sequencial, validação de datas/fuso, bloqueio de horários, persistência atômica e reconexão) localmente com:

```bash
npm test
```

Os testes usam o runner nativo do Node (`node --test`) e simulam clientes e mensagens em memória e diretórios temporários.

---

## 🛠️ Solução de Problemas Comuns

- **QR Code não aparece, sessão expirada ou erro de pareamento:**
  Apague o cache temporário e as credenciais salvas para gerar um novo QR Code limpo:
  ```bash
  rm -rf .baileys_cache .baileys_auth
  npm start
  ```
- **Mensagem "Sessão substituída por outro dispositivo/instância":**
  Significa que outra instância do bot conectou usando as mesmas credenciais em `.baileys_auth/`. Garanta que apenas um processo `npm start` está rodando.
- **Bot não responde às suas próprias mensagens:**
  Isso é intencional (`fromMe` é ignorado) para impedir que o bot responda a si mesmo em loop. Para testar no WhatsApp real, envie mensagem a partir de **outro número**.

---

## 📂 Estrutura do Projeto

```text
.
├── chatbot.js                         # Ponto de entrada e gerenciamento de sinais do processo
├── package.json                       # Scripts (start, test) e dependências
├── .env.example                       # Exemplo de variáveis de ambiente
├── assets/                            # Imagens e logotipos da barbearia
├── data/                              # Persistência local (bookings.json gerado em execução)
├── tests/                             # Suíte de testes automatizados (node --test)
└── src/
    ├── config/barbershop.js           # Serviços, barbeiros, expediente e configurações
    ├── shared/utils.js                # Utilitários de digitação e saudação
    ├── bot/
    │   ├── index.js                   # Ciclo de vida do cliente WhatsApp e reconexão
    │   ├── services/MessageQueue.js   # Fila sequencial por usuário
    │   ├── models/
    │   │   ├── DataModel.js           # Leitura do catálogo e filtro de horários por data
    │   │   ├── SessionModel.js        # Controle de sessões em memória com TTL
    │   │   └── BookingRepository.js   # Persistência atômica em JSON com bloqueio de conflitos
    │   ├── views/BotView.js           # Templates de mensagens do WhatsApp
    │   └── controllers/
    │       ├── ChatController.js      # Roteamento de entrada e menu principal
    │       └── BookingController.js   # Funil completo de agendamento
    └── web/
        ├── index.html                 # Landing Page
        ├── cadastro.html              # Página de cadastro de clientes
        ├── cadastro.css               # Estilos da página de cadastro
        ├── cadastro.js                # Validação e persistência local no navegador
        ├── script.js                  # Inicialização AOS da Landing Page
        └── style.scss / style.css     # Estilos da Landing Page
```
