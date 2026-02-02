#include "UPAMesh.h"

UPAMesh::UPAMesh(Role role, const char *deviceId, const char *prefix, const char *password, uint16_t port, uint8_t channel)
    : _role(role), _deviceId(deviceId), _prefix(prefix), _password(password), _port(port), _channel(channel), _bridgeSsid(nullptr),
      _bridgePass(nullptr) {}

void UPAMesh::setBridgeCredentials(const char *ssid, const char *password) {
  _bridgeSsid = ssid;
  _bridgePass = password;
}

void UPAMesh::begin() {
  initMesh();
}

void UPAMesh::loop() {
  _mesh.update();
}

void UPAMesh::onReceive(const std::function<void(const JsonDocument &)> &cb) {
  _receiveCb = cb;
}

void UPAMesh::onNewConnection(const std::function<void(uint32_t)> &cb) {
  _newConnectionCb = cb;
}

void UPAMesh::onChangedConnections(const std::function<void()> &cb) {
  _changedConnectionCb = cb;
}

void UPAMesh::onDroppedConnection(const std::function<void(uint32_t)> &cb) {
  _droppedConnectionCb = cb;
}

void UPAMesh::send(uint32_t to, const JsonDocument &data, const char *type) {
  StaticJsonDocument<512> out;
  buildEnvelope(type, data, out);
  String payload;
  serializeJson(out, payload);
  _mesh.sendSingle(to, payload);
}

void UPAMesh::broadcast(const JsonDocument &data, const char *type) {
  StaticJsonDocument<512> out;
  buildEnvelope(type, data, out);
  String payload;
  serializeJson(out, payload);
  _mesh.sendBroadcast(payload);
}

void UPAMesh::announce() {
  StaticJsonDocument<64> data;
  data["status"] = "online";
  broadcast(data, "hello");
}

uint32_t UPAMesh::nodeId() const {
  return _mesh.getNodeId();
}

const char *UPAMesh::deviceId() const {
  return _deviceId;
}

UPAMesh::Role UPAMesh::role() const {
  return _role;
}

Scheduler &UPAMesh::scheduler() {
  return _scheduler;
}

void UPAMesh::initMesh() {
  _mesh.setDebugMsgTypes(ERROR | STARTUP);
  _mesh.init(_prefix, _password, &_scheduler, _port, WIFI_AP_STA, _channel);

  if (_role == Role::Gateway || _role == Role::Bridge) {
    _mesh.setRoot(true);
    _mesh.setContainsRoot(true);
  } else {
    _mesh.setContainsRoot(true);
  }

  if (_role == Role::Bridge && _bridgeSsid && _bridgeSsid[0] != '\0') {
    _mesh.stationManual(_bridgeSsid, _bridgePass ? _bridgePass : "");
  }

  _mesh.onReceive([this](uint32_t from, String &msg) { handleReceive(from, msg); });
  _mesh.onNewConnection([this](uint32_t nodeId) {
    if (_newConnectionCb) {
      _newConnectionCb(nodeId);
    }
  });
  _mesh.onChangedConnections([this]() {
    if (_changedConnectionCb) {
      _changedConnectionCb();
    }
  });
  _mesh.onDroppedConnection([this](uint32_t nodeId) {
    if (_droppedConnectionCb) {
      _droppedConnectionCb(nodeId);
    }
  });
}

void UPAMesh::handleReceive(uint32_t from, String &msg) {
  StaticJsonDocument<512> doc;
  DeserializationError err = deserializeJson(doc, msg);
  if (err) {
    return;
  }
  doc["from"] = from;
  if (_receiveCb) {
    _receiveCb(doc);
  }
}

void UPAMesh::buildEnvelope(const char *type, const JsonDocument &data, JsonDocument &out) {
  out["type"] = type;
  out["role"] = roleLabel();
  out["deviceId"] = _deviceId;
  out["nodeId"] = _mesh.getNodeId();
  out["ts"] = millis();
  out["data"] = data.as<JsonVariant>();
}

const char *UPAMesh::roleLabel() const {
  switch (_role) {
    case Role::Node:
      return "node";
    case Role::Gateway:
      return "gateway";
    case Role::Bridge:
      return "bridge";
    default:
      return "node";
  }
}
