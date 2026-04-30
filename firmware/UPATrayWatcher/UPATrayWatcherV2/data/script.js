const state = {
  socket: null,
  reconnectTimer: null,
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

function updateDistance(valueNode, statusNode, value, status) {
  valueNode.textContent = value

  if (status === "OK") {
    setBadge(statusNode, "OK", "ok")
    return
  }

  if (status === "NO_SIGNAL") {
    setBadge(statusNode, "NO SIGNAL", "")
    return
  }

  setBadge(statusNode, status, "bad")
}

function updateDashboard(data) {
  nodes.temp.textContent = Number(data.temp).toFixed(1)
  nodes.hum.textContent = Number(data.hum).toFixed(1)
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
}

function connectWebSocket() {
  const gateway = `ws://${window.location.hostname}/ws`
  state.socket = new WebSocket(gateway)

  state.socket.onopen = () => {
    setBadge(nodes.connection, "CONNECTED", "ok")
    state.socket.send("status")
  }

  state.socket.onmessage = (event) => {
    updateDashboard(JSON.parse(event.data))
  }

  state.socket.onclose = () => {
    setBadge(nodes.connection, "RECONNECTING", "bad")
    clearTimeout(state.reconnectTimer)
    state.reconnectTimer = setTimeout(connectWebSocket, 1500)
  }

  state.socket.onerror = () => {
    state.socket.close()
  }
}

window.addEventListener("load", connectWebSocket)
