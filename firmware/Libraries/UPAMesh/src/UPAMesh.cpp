#include "UPAMesh.h"

UPAMesh::UPAMesh(Role role, const char *deviceId, const char *prefix, const char *password, uint16_t port, uint8_t channel,
                 uint32_t intervalMs)
    : _role(role), _deviceId(deviceId), _prefix(prefix), _password(password), _port(port), _channel(channel), _intervalMs(intervalMs),
      _lastSendMs(0), _hasData(false), _dataType(MsgType::Unknown), _dataDoc(kDataCapacity), _outDoc(kDataCapacity + kEnvelopeExtra) {}

void UPAMesh::begin() {
  initMesh();
}

void UPAMesh::loop() {
  _mesh.update();
  if (_intervalMs == 0 || !_hasData) {
    return;
  }
  uint32_t now = millis();
  if (now - _lastSendMs >= _intervalMs) {
    broadcast();
  }
}

void UPAMesh::onReceive(const std::function<void(const JsonDocument &)> &cb) {
  _receiveCb = cb;
}

bool UPAMesh::isType(const JsonDocument &doc, MsgType expected) const {
  return getType(doc) == expected;
}

UPAMesh::MsgType UPAMesh::getType(const JsonDocument &doc) const {
  const char *type = doc["type"] | "";
  return parseType(type);
}

bool UPAMesh::setData(const JsonDocument &data, MsgType type) {
  if (type == MsgType::Unknown) {
    return false;
  }
  _dataDoc.clear();
  if (!_dataDoc.set(data)) {
    return false;
  }
  _dataType = type;
  _hasData = true;
  return true;
}

bool UPAMesh::send(uint32_t to) {
  if (!_hasData) {
    return false;
  }
  _outDoc.clear();
  buildEnvelope(_dataType, _dataDoc, _outDoc);
  String payload;
  serializeJson(_outDoc, payload);
  _mesh.sendSingle(to, payload);
  _lastSendMs = millis();
  return true;
}

bool UPAMesh::broadcast() {
  if (!_hasData) {
    return false;
  }
  _outDoc.clear();
  buildEnvelope(_dataType, _dataDoc, _outDoc);
  String payload;
  serializeJson(_outDoc, payload);
  _mesh.sendBroadcast(payload);
  _lastSendMs = millis();
  return true;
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

void UPAMesh::initMesh() {
  _mesh.setDebugMsgTypes(ERROR | STARTUP);
  _mesh.init(_prefix, _password, &_scheduler, _port, WIFI_AP_STA, _channel);

  if (_role == Role::Gateway) {
    _mesh.setRoot(true);
    _mesh.setContainsRoot(true);
  } else {
    _mesh.setContainsRoot(true);
  }

  _mesh.onReceive([this](uint32_t from, String &msg) { handleReceive(from, msg); });
}

void UPAMesh::handleReceive(uint32_t from, String &msg) {
  DynamicJsonDocument doc(kDataCapacity);
  DeserializationError err = deserializeJson(doc, msg);
  if (err) {
    return;
  }
  doc["from"] = from;
  if (_receiveCb) {
    _receiveCb(doc);
  }
}

void UPAMesh::buildEnvelope(MsgType type, const JsonDocument &data, JsonDocument &out) {
  out["type"] = typeLabel(type);
  out["role"] = roleLabel();
  out["deviceId"] = _deviceId;
  out["nodeId"] = _mesh.getNodeId();
  out["ts"] = millis();
  out["data"] = data.as<JsonVariant>();
}

const char *UPAMesh::typeLabel(MsgType type) {
  switch (type) {
    case MsgType::Status:
      return "status";
    case MsgType::Control:
      return "control";
    case MsgType::Hello:
      return "hello";
    case MsgType::Ack:
      return "ack";
    case MsgType::Event:
      return "event";
    default:
      return "unknown";
  }
}

UPAMesh::MsgType UPAMesh::parseType(const char *type) {
  if (!type || type[0] == '\0') {
    return MsgType::Unknown;
  }
  if (strcmp(type, "status") == 0) {
    return MsgType::Status;
  }
  if (strcmp(type, "control") == 0) {
    return MsgType::Control;
  }
  if (strcmp(type, "hello") == 0) {
    return MsgType::Hello;
  }
  if (strcmp(type, "ack") == 0) {
    return MsgType::Ack;
  }
  if (strcmp(type, "event") == 0) {
    return MsgType::Event;
  }
  return MsgType::Unknown;
}

const char *UPAMesh::roleLabel() const {
  switch (_role) {
    case Role::Node:
      return "node";
    case Role::Gateway:
      return "gateway";
    case Role::Repeater:
      return "repeater";
    default:
      return "node";
  }
}
