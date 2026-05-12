const RESET_REASONS = {
  0: "Reset reason can not be determined",
  1: "Reset due to power-on event",
  2: "Reset by external pin (not applicable for ESP32)",
  3: "Software reset via esp_restart",
  4: "Software reset due to exception/panic",
  5: "Reset (software or hardware) due to interrupt watchdog",
  6: "Reset due to task watchdog",
  7: "Reset due to other watchdogs",
  8: "Reset after exiting deep sleep mode",
  9: "Brownout reset (software or hardware)",
  10: "Reset over SDIO",
  11: "Reset by USB peripheral",
  12: "Reset by JTAG",
  13: "Reset due to efuse error",
  14: "Reset due to power glitch detected",
  15: "Reset due to CPU lock up (double exception)",
}

const state = {
  pollTimer: null,
}

const nodes = {
  connection: document.getElementById("connection"),
  temp: document.getElementById("temp"),
  hum: document.getElementById("hum"),
  envStatus: document.getElementById("env-status"),
  d1: document.getElementById("d1"),
  d2: document.getElementById("d2"),
  d1Status: document.getElementById("d1-status"),
  d2Status: document.getElementById("d2-status"),
  s1Status: document.getElementById("s1-status"),
  s2Status: document.getElementById("s2-status"),
  s1Time: document.getElementById("s1-time"),
  s2Time: document.getElementById("s2-time"),
  slotS1Card: document.getElementById("slot-s1-card"),
  slotS2Card: document.getElementById("slot-s2-card"),
  alarmStatus: document.getElementById("alarm-status"),
  alarmPattern: document.getElementById("alarm-pattern"),
  i2cStatus: document.getElementById("i2c-status"),
  uptime: document.getElementById("uptime"),
  resetReason: document.getElementById("reset-reason"),
  configStatus: document.getElementById("config-status"),
  configForm: document.getElementById("config-form"),
  configReset: document.getElementById("config-reset"),
  espRestart: document.getElementById("esp-restart"),
  configMessage: document.getElementById("config-message"),
  resetCount: document.getElementById("reset-count"),
  resetHistoryBody: document.getElementById("reset-history-body"),
  hold: document.getElementById("hold"),
  warn1: document.getElementById("warn1"),
  warn2: document.getElementById("warn2"),
  warn3: document.getElementById("warn3"),
  warn4: document.getElementById("warn4"),
  warn5: document.getElementById("warn5"),
}

function setBadge(node, text, type) {
  node.textContent = text
  node.classList.remove("ok", "bad")

  if (type) {
    node.classList.add(type)
  }
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60)
  const remain = seconds % 60
  return `${String(minutes).padStart(2, "0")}:${String(remain).padStart(2, "0")}`
}

function formatUptime(seconds) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remain = seconds % 60
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(remain).padStart(2, "0")}`
}

function msToMinutes(value) {
  return Math.round(value / 60000)
}

function minutesToMs(value) {
  return Math.round(Number(value) * 60000)
}

function updateDistance(valueNode, statusNode, value, status) {
  if (status === "OK") {
    valueNode.textContent = `${value} mm`
    setBadge(statusNode, "OK", "ok")
    return
  }

  if (status === "NO_SIGNAL") {
    valueNode.textContent = "NO SIGNAL"
    setBadge(statusNode, "NO SIGNAL", "")
    return
  }

  if (status === "TIMEOUT") {
    valueNode.textContent = "TIMEOUT"
    setBadge(statusNode, "TIMEOUT", "bad")
    return
  }

  valueNode.textContent = "ERROR"
  setBadge(statusNode, "ERROR", "bad")
}

function updateDashboard(data) {
  setBadge(nodes.connection, "LIVE", "ok")
  nodes.temp.textContent = data.tempOk && data.temp !== null ? `${Number(data.temp).toFixed(1)}°C` : "ERROR"
  nodes.hum.textContent = data.humOk && data.hum !== null ? `${Number(data.hum).toFixed(1)}%` : "ERROR"
  setBadge(nodes.envStatus, data.tempOk && data.humOk ? "OK" : "ERROR", data.tempOk && data.humOk ? "ok" : "bad")

  updateDistance(nodes.d1, nodes.d1Status, data.d1, data.d1Status)
  updateDistance(nodes.d2, nodes.d2Status, data.d2, data.d2Status)

  nodes.s1Status.textContent = data.s1 ? "OCCUPIED" : "EMPTY"
  nodes.s2Status.textContent = data.s2 ? "OCCUPIED" : "EMPTY"
  nodes.s1Time.textContent = formatTime(data.s1sec)
  nodes.s2Time.textContent = formatTime(data.s2sec)
  nodes.slotS1Card.classList.toggle("active", data.s1)
  nodes.slotS2Card.classList.toggle("active", data.s2)

  setBadge(nodes.alarmStatus, data.alarmOn ? "ON" : "OFF", data.alarmOn ? "bad" : "ok")
  nodes.alarmPattern.textContent = data.alarm
  nodes.i2cStatus.textContent = data.i2cDead ? "DEAD" : data.i2c1Dead || data.i2c2Dead ? "PARTIAL" : "OK"
  nodes.uptime.textContent = formatUptime(data.uptime)
  nodes.resetReason.textContent = RESET_REASONS[data.rr] || "Unknown"
}

function fillConfigForm(data) {
  nodes.hold.value = msToMinutes(data.trayHoldMs)
  nodes.warn1.value = msToMinutes(data.warnThreshold1Ms)
  nodes.warn2.value = msToMinutes(data.warnThreshold2Ms)
  nodes.warn3.value = msToMinutes(data.warnThreshold3Ms)
  nodes.warn4.value = msToMinutes(data.warnThreshold4Ms)
  nodes.warn5.value = msToMinutes(data.warnThreshold5Ms)
  setBadge(nodes.configStatus, "LOADED", "ok")
}

function readConfigForm() {
  return {
    trayHoldMs: minutesToMs(nodes.hold.value),
    warnThreshold1Ms: minutesToMs(nodes.warn1.value),
    warnThreshold2Ms: minutesToMs(nodes.warn2.value),
    warnThreshold3Ms: minutesToMs(nodes.warn3.value),
    warnThreshold4Ms: minutesToMs(nodes.warn4.value),
    warnThreshold5Ms: minutesToMs(nodes.warn5.value),
  }
}

function validateConfig(data) {
  return data.trayHoldMs > data.warnThreshold5Ms && data.warnThreshold5Ms > data.warnThreshold4Ms && data.warnThreshold4Ms > data.warnThreshold3Ms && data.warnThreshold3Ms > data.warnThreshold2Ms && data.warnThreshold2Ms > data.warnThreshold1Ms && data.warnThreshold1Ms > 0
}

async function loadConfig() {
  try {
    const response = await fetch("/api/config", { cache: "no-store" })
    if (!response.ok) {
      throw new Error("config load failed")
    }

    fillConfigForm(await response.json())
  } catch (error) {
    console.error(error)
    setBadge(nodes.configStatus, "ERROR", "bad")
  }
}

async function saveConfig(event) {
  event.preventDefault()

  if (!window.confirm("Yakin menyimpan konfigurasi? ESP32 akan restart setelah config tersimpan.")) {
    return
  }

  const data = readConfigForm()

  if (!validateConfig(data)) {
    setBadge(nodes.configStatus, "INVALID", "bad")
    nodes.configMessage.textContent = "Urutan harus: hold > warn 5 > warn 4 > warn 3 > warn 2 > warn 1."
    return
  }

  const body = new URLSearchParams()
  Object.entries(data).forEach(([key, value]) => body.set(key, String(value)))

  try {
    const response = await fetch("/api/config", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    })
    const result = await response.json()

    if (!response.ok) {
      throw new Error(result.error || "config save failed")
    }

    fillConfigForm(result)
    nodes.configMessage.textContent = "Config tersimpan. ESP32 sedang restart. Tunggu beberapa detik sampai reconnect."
    setBadge(nodes.configStatus, "SAVED", "ok")
    setBadge(nodes.connection, "RESTARTING", "bad")
    await fetch("/api/restart", { method: "POST" })
  } catch (error) {
    console.error(error)
    nodes.configMessage.textContent = error.message
    setBadge(nodes.configStatus, "ERROR", "bad")
  }
}

async function resetConfig() {
  try {
    const response = await fetch("/api/config/reset", { method: "POST" })
    if (!response.ok) {
      throw new Error("config reset failed")
    }

    fillConfigForm(await response.json())
    nodes.configMessage.textContent = "Config dikembalikan ke default produksi."
    setBadge(nodes.configStatus, "DEFAULT", "ok")
  } catch (error) {
    console.error(error)
    nodes.configMessage.textContent = error.message
    setBadge(nodes.configStatus, "ERROR", "bad")
  }
}

async function restartEsp() {
  if (!window.confirm("Yakin restart ESP32 sekarang?")) {
    return
  }

  try {
    setBadge(nodes.connection, "RESTARTING", "bad")
    nodes.configMessage.textContent = "ESP32 sedang restart. Tunggu beberapa detik sampai reconnect."
    await fetch("/api/restart", { method: "POST" })
  } catch (error) {
    console.error(error)
  }
}

async function fetchStatus() {
  try {
    const response = await fetch(`/api/status?t=${Date.now()}`, { cache: "no-store" })
    if (!response.ok) {
      throw new Error("status fetch failed")
    }

    updateDashboard(await response.json())
  } catch (error) {
    console.error(error)
    setBadge(nodes.connection, "RETRYING", "bad")
  }
}

async function loadResetHistory() {
  try {
    const response = await fetch("/api/reset-history", { cache: "no-store" })
    if (!response.ok) throw new Error("history fetch failed")
    const data = await response.json()
    const records = data.r || []
    nodes.resetCount.textContent = records.length
    nodes.resetHistoryBody.innerHTML = ""
    for (const rec of records) {
      const tr = document.createElement("tr")
      if (nodes.resetHistoryBody.children.length % 2) tr.classList.add("alt")
      tr.innerHTML = `<td>${rec.b}</td><td>${formatUptime(rec.u)}</td><td>${rec.rs}</td>`
      nodes.resetHistoryBody.appendChild(tr)
    }
  } catch (error) {
    console.error(error)
  }
}

function startPolling() {
  fetchStatus()

  if (state.pollTimer !== null) {
    window.clearInterval(state.pollTimer)
  }

  state.pollTimer = window.setInterval(fetchStatus, 1000)
}

window.addEventListener("load", () => {
  startPolling()
  loadConfig()
  loadResetHistory()
  nodes.configForm.addEventListener("submit", saveConfig)
  nodes.configReset.addEventListener("click", resetConfig)
  nodes.espRestart.addEventListener("click", restartEsp)
  document.getElementById("reset-history-refresh").addEventListener("click", loadResetHistory)
})
