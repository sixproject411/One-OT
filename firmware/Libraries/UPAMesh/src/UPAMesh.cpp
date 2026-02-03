#include "UPAMesh.h"

UPAMesh::UPAMesh(Role role, const char *deviceId, const char *prefix, const char *password, uint16_t port, uint8_t channel)
    : _role(role), _deviceId(deviceId), _prefix(prefix), _password(password), _port(port), _channel(channel),
      _periodicData{DynamicJsonDocument(kDataCapacity), DynamicJsonDocument(kDataCapacity), DynamicJsonDocument(kDataCapacity),
                    DynamicJsonDocument(kDataCapacity), DynamicJsonDocument(kDataCapacity)},
      _outDoc(kDataCapacity + kEnvelopeExtra) {
  for (size_t i = 0; i < kMsgTypeCount; ++i) {
    _periodicInterval[i] = 0;
    _periodicLastMs[i] = 0;
    _periodicEnabled[i] = false;
    _periodicHasData[i] = false;
  }
}

void UPAMesh::begin() {
  initMesh();
}

void UPAMesh::loop() {
  _mesh.update();
  uint32_t now = millis();
  for (size_t i = 0; i < kMsgTypeCount; ++i) {
    if (!_periodicEnabled[i] || !_periodicHasData[i] || _periodicInterval[i] == 0) {
      continue;
    }
    if (now - _periodicLastMs[i] < _periodicInterval[i]) {
      continue;
    }
    _outDoc.clear();
    buildEnvelope(indexType(i), _periodicData[i], _outDoc);
    String payload;
    serializeJson(_outDoc, payload);
    _mesh.sendBroadcast(payload);
    _periodicLastMs[i] = now;
  }
}

void UPAMesh::onReceive(const ReceiveCallback &cb) {
  _receiveCb = cb;
}

void UPAMesh::onNodeConnected(const ConnectionCallback &cb) {
  _connectedCb = cb;
}

void UPAMesh::onNodeDisconnected(const ConnectionCallback &cb) {
  _disconnectedCb = cb;
}

void UPAMesh::onChangedConnections(const ChangedCallback &cb) {
  _changedCb = cb;
}

bool UPAMesh::setPeriodic(MsgType type, uint32_t intervalMs) {
  int8_t idx = typeIndex(type);
  if (idx < 0) {
    return false;
  }
  _periodicInterval[idx] = intervalMs;
  _periodicEnabled[idx] = intervalMs > 0;
  return true;
}

bool UPAMesh::setPeriodicData(MsgType type, const JsonDocument &data) {
  int8_t idx = typeIndex(type);
  if (idx < 0) {
    return false;
  }
  _periodicData[idx].clear();
  if (!_periodicData[idx].set(data)) {
    return false;
  }
  _periodicHasData[idx] = true;
  return true;
}

bool UPAMesh::enablePeriodic(MsgType type, bool enabled) {
  int8_t idx = typeIndex(type);
  if (idx < 0) {
    return false;
  }
  _periodicEnabled[idx] = enabled;
  return true;
}

bool UPAMesh::sendNow(uint32_t to, MsgType type, const JsonDocument &data) {
  if (type == MsgType::Unknown) {
    return false;
  }
  _outDoc.clear();
  buildEnvelope(type, data, _outDoc);
  String payload;
  serializeJson(_outDoc, payload);
  _mesh.sendSingle(to, payload);
  return true;
}

bool UPAMesh::broadcastNow(MsgType type, const JsonDocument &data) {
  if (type == MsgType::Unknown) {
    return false;
  }
  _outDoc.clear();
  buildEnvelope(type, data, _outDoc);
  String payload;
  serializeJson(_outDoc, payload);
  _mesh.sendBroadcast(payload);
  return true;
}

uint32_t UPAMesh::nodeId() {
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

  _mesh.onNewConnection([this](uint32_t nodeId) {
    if (_connectedCb) _connectedCb(nodeId);
  });

  _mesh.onDroppedConnection([this](uint32_t nodeId) {
    if (_disconnectedCb) _disconnectedCb(nodeId);
  });

  _mesh.onChangedConnections([this]() {
    if (_changedCb) _changedCb();
  });
}

void UPAMesh::handleReceive(uint32_t from, String &msg) {
  DynamicJsonDocument doc(kDataCapacity);
  DeserializationError err = deserializeJson(doc, msg);
  if (err) {
    return;
  }
  if (_receiveCb) {
    MsgType type = parseType(doc["type"] | "");
    _receiveCb(type, from, doc);
  }
}

void UPAMesh::buildEnvelope(MsgType type, const JsonDocument &data, JsonDocument &out) {
  out["type"] = typeLabel(type);
  out["role"] = roleLabel();
  out["deviceId"] = _deviceId;
  out["nodeId"] = _mesh.getNodeId();
  out["ts"] = millis();
  out["data"].set(data);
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

int8_t UPAMesh::typeIndex(MsgType type) {
  switch (type) {
    case MsgType::Status:
      return 0;
    case MsgType::Control:
      return 1;
    case MsgType::Hello:
      return 2;
    case MsgType::Ack:
      return 3;
    case MsgType::Event:
      return 4;
    default:
      return -1;
  }
}

UPAMesh::MsgType UPAMesh::indexType(size_t index) {
  switch (index) {
    case 0:
      return MsgType::Status;
    case 1:
      return MsgType::Control;
    case 2:
      return MsgType::Hello;
    case 3:
      return MsgType::Ack;
    case 4:
      return MsgType::Event;
    default:
      return MsgType::Unknown;
  }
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

std::list<uint32_t> UPAMesh::getNodeList(bool includeSelf) {
  return _mesh.getNodeList(includeSelf);
}

bool UPAMesh::isConnected(uint32_t nodeId) {
  return _mesh.isConnected(nodeId);
}

size_t UPAMesh::nodeCount() {
  return _mesh.getNodeList().size();
}

String UPAMesh::topologyJson(bool pretty) {
  return _mesh.subConnectionJson(pretty);
}
