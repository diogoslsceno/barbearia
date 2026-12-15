;(() => {
  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  const STORAGE_KEY = "barber:clients"

  const avatarTrigger = document.getElementById("avatarTrigger")
  const avatarInput = document.getElementById("avatarInput")
  const avatarPreview = document.getElementById("avatarPreview")
  const avatarPlaceholder = document.getElementById("avatarPlaceholder")
  const form = document.getElementById("cadastroForm")
  const submitBtn = document.getElementById("submitBtn")
  const successOverlay = document.getElementById("successOverlay")
  const resetBtn = document.getElementById("btnNovoCadastro")
  const lgpdCheckbox = document.getElementById("lgpdCheckbox")
  const lgpdBlock = document.getElementById("lgpdBlock")

  let lgpdAccepted = false
  let toastTimer = null

  function setMsg(id, text, type) {
    const el = document.getElementById(id)
    el.textContent = text
    el.className = "field-msg" + (type ? ` show ${type}` : "")
  }

  function markValid(id) {
    const el = document.getElementById(id)
    el.classList.add("valid")
    el.classList.remove("invalid")
  }

  function markInvalid(id) {
    const el = document.getElementById(id)
    el.classList.add("invalid")
    el.classList.remove("valid")
  }

  function clearState(id) {
    document.getElementById(id).classList.remove("valid", "invalid")
  }

  function showToast(msg, type = "error") {
    const toast = document.getElementById("toast")
    document.getElementById("toastMsg").textContent = msg
    document.getElementById("toastIcon").className =
      `fa-solid ti ${type === "error" ? "fa-circle-exclamation" : "fa-circle-check"}`
    toast.className = `toast toast-${type} show`
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => {
      toast.className = "toast"
    }, 3800)
  }

  function checkMatch() {
    const senha = document.getElementById("senha").value
    const confirmar = document.getElementById("confirmar").value
    const el = document.getElementById("confirmar")

    if (!confirmar) {
      el.className = "with-eye"
      setMsg("confirmar-msg", "", "")
      return
    }

    if (senha === confirmar) {
      markValid("confirmar")
      setMsg("confirmar-msg", "✓ Senhas coincidem", "success")
    } else {
      markInvalid("confirmar")
      setMsg("confirmar-msg", "As senhas não coincidem", "error")
    }
  }

  function saveClientLocally(client) {
    try {
      const existing = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]")
      const list = Array.isArray(existing) ? existing : []
      list.push(client)
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
    } catch {
      // Storage indisponível (navegação privada / bloqueio de cookies)
    }
  }

  function resetForm() {
    form.reset()
    successOverlay.classList.remove("show")
    submitBtn.style.display = ""
    avatarPreview.style.display = "none"
    avatarPlaceholder.style.display = ""
    ;["nome", "email", "telefone", "senha", "confirmar", "servico"].forEach(
      (id) => {
        clearState(id)
        setMsg(`${id}-msg`, "", "")
      }
    )
    document.getElementById("strengthBar").style.width = "0"
    lgpdAccepted = false
    lgpdCheckbox.checked = false
    setMsg("lgpd-msg", "", "")
  }

  avatarTrigger.addEventListener("click", () => avatarInput.click())
  avatarTrigger.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      avatarInput.click()
    }
  })

  avatarInput.addEventListener("change", function () {
    const file = this.files[0]
    if (!file) return
    if (!file.type || !file.type.startsWith("image/")) {
      showToast("Selecione um arquivo de imagem válido.")
      this.value = ""
      return
    }
    const reader = new FileReader()
    reader.onload = (e) => {
      avatarPreview.src = e.target.result
      avatarPreview.style.display = "block"
      avatarPlaceholder.style.display = "none"
    }
    reader.readAsDataURL(file)
  })

  document.getElementById("telefone").addEventListener("input", function () {
    let v = this.value.replace(/\D/g, "").slice(0, 11)
    if (v.length > 10) {
      v = v.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3")
    } else if (v.length > 6) {
      v = v.replace(/^(\d{2})(\d{4})(\d+)/, "($1) $2-$3")
    } else if (v.length > 2) {
      v = v.replace(/^(\d{2})(\d+)/, "($1) $2")
    }
    this.value = v
  })

  document.querySelectorAll(".pwd-eye[data-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = document.getElementById(btn.dataset.target)
      const icon = btn.querySelector("i")
      const isHidden = target.type === "password"
      target.type = isHidden ? "text" : "password"
      icon.className = isHidden ? "fa-solid fa-eye-slash" : "fa-solid fa-eye"
      btn.setAttribute(
        "aria-label",
        isHidden ? "Ocultar senha" : "Mostrar senha"
      )
    })
  })

  document.getElementById("senha").addEventListener("input", function () {
    const v = this.value
    let score = 0
    if (v.length >= 6) score++
    if (v.length >= 10) score++
    if (/[A-Z]/.test(v)) score++
    if (/[0-9]/.test(v)) score++
    if (/[^A-Za-z0-9]/.test(v)) score++

    const bar = document.getElementById("strengthBar")
    bar.style.width = `${(score / 5) * 100}%`
    bar.style.background =
      score < 2 ? "#E05555" : score < 4 ? "#F0A843" : "#2DC98A"
    checkMatch()
  })

  document.getElementById("confirmar").addEventListener("input", checkMatch)

  document.getElementById("nome").addEventListener("blur", function () {
    if (this.value.trim().length < 3) {
      markInvalid("nome")
      setMsg("nome-msg", "Informe o nome completo", "error")
    } else {
      markValid("nome")
      setMsg("nome-msg", "", "")
    }
  })

  document.getElementById("email").addEventListener("blur", function () {
    if (!EMAIL_REGEX.test(this.value.trim())) {
      markInvalid("email")
      setMsg("email-msg", "E-mail inválido", "error")
    } else {
      markValid("email")
      setMsg("email-msg", "", "")
    }
  })

  document.getElementById("telefone").addEventListener("blur", function () {
    if (this.value.replace(/\D/g, "").length < 10) {
      markInvalid("telefone")
      setMsg("telefone-msg", "Telefone incompleto", "error")
    } else {
      markValid("telefone")
      setMsg("telefone-msg", "", "")
    }
  })

  document.getElementById("senha").addEventListener("blur", function () {
    if (this.value.length < 6) {
      markInvalid("senha")
      setMsg("senha-msg", "Mínimo de 6 caracteres", "error")
    } else {
      markValid("senha")
      setMsg("senha-msg", "", "")
    }
  })

  lgpdCheckbox.addEventListener("change", function () {
    lgpdAccepted = this.checked
    if (lgpdAccepted) {
      setMsg("lgpd-msg", "✓ Termos aceitos.", "success")
    } else {
      setMsg("lgpd-msg", "", "")
    }
  })

  form.addEventListener("submit", (e) => {
    e.preventDefault()

    const nome = document.getElementById("nome").value.trim()
    const email = document.getElementById("email").value.trim()
    const telefone = document
      .getElementById("telefone")
      .value.replace(/\D/g, "")
    const senha = document.getElementById("senha").value
    const confirmar = document.getElementById("confirmar").value
    const servico = document.getElementById("servico").value

    if (nome.length < 3) {
      markInvalid("nome")
      setMsg("nome-msg", "Informe o nome completo", "error")
      showToast("Preencha o nome completo.")
      return
    }
    if (!EMAIL_REGEX.test(email)) {
      markInvalid("email")
      setMsg("email-msg", "E-mail inválido", "error")
      showToast("Informe um e-mail válido.")
      return
    }
    if (telefone.length < 10) {
      markInvalid("telefone")
      setMsg("telefone-msg", "Telefone incompleto", "error")
      showToast("Informe um telefone válido.")
      return
    }
    if (senha.length < 6) {
      markInvalid("senha")
      setMsg("senha-msg", "Mínimo de 6 caracteres", "error")
      showToast("Senha muito curta.")
      return
    }
    if (senha !== confirmar) {
      markInvalid("confirmar")
      setMsg("confirmar-msg", "As senhas não coincidem", "error")
      showToast("As senhas não coincidem.")
      return
    }
    if (!lgpdAccepted) {
      setMsg(
        "lgpd-msg",
        "Você precisa aceitar os termos para continuar.",
        "error"
      )
      lgpdBlock.scrollIntoView({ behavior: "smooth", block: "center" })
      showToast("Aceite os termos da LGPD para continuar.")
      return
    }

    submitBtn.classList.add("loading")
    setTimeout(() => {
      saveClientLocally({
        nome,
        email,
        telefone,
        servicoPreferido: servico || null,
        lgpdAcceptedAt: new Date().toISOString(),
      })
      submitBtn.classList.remove("loading")
      submitBtn.style.display = "none"
      successOverlay.classList.add("show")
      showToast("Cliente cadastrado com sucesso!", "success")
    }, 600)
  })

  resetBtn.addEventListener("click", resetForm)
})()
