#include "UPAMesh.h"

UPAMesh::UPAMesh()
    : mesh(),
      role(UPA_MESH_NODE),
      started(false),
      hasStationConfig(false),
      stationSsid(),
      stationPassword(),
      announceMessage("__bridge__"),
      announceIntervalMs(2000),
      lastAnnounceAt(0),
      bridgeNodeId(0),
      receiveCallback(nullptr),
      newConnectionCallback(nullptr),
      droppedConnectionCallback(nullptr),
      changedConnectionsCallback(nullptr),
      nodeDelayCallback(nullptr),
      timeAdjustedCallback(nullptr) {}

void UPAMesh::setStationConfig(const char* ssid, const char* password) {
  stationSsid = ssid ? ssid : "";
  stationPassword = password ? password : "";
  hasStationConfig = stationSsid.length() > 0;
}

void UPAMesh::setAnnounceInterval(unsigned long intervalMs) {
  announceIntervalMs = intervalMs;
}

void UPAMesh::setAnnounceMessage(const String& msg) {
  announceMessage = msg;
}

void UPAMesh::begin(UPAMeshRole meshRole, const char* prefix,
                    const char* password, uint16_t port, uint8_t channel,
                    uint8_t hidden) {
  if (started) {
    return;
  }

  role = meshRole;
  bridgeNodeId = 0;
  lastAnnounceAt = 0;

  mesh.init(prefix, password, port, WIFI_AP_STA, channel, hidden);

  if (role == UPA_MESH_BRIDGE) {
    if (hasStationConfig) {
      mesh.stationManual(stationSsid.c_str(), stationPassword.c_str());
    }
    mesh.setRoot(true);
    mesh.setContainsRoot(true);
  } else {
    mesh.setContainsRoot(true);
  }

  mesh.onReceive([this](uint32_t from, String& msg) { handleReceive(from, msg); });
  mesh.onNewConnection([this](uint32_t nodeId) { handleNewConnection(nodeId); });
  mesh.onDroppedConnection(
      [this](uint32_t nodeId) { handleDroppedConnection(nodeId); });
  mesh.onChangedConnections([this]() { handleChangedConnections(); });
  mesh.onNodeDelayReceived([this](uint32_t nodeId, int32_t delay) {
    if (nodeDelayCallback) nodeDelayCallback(nodeId, delay);
  });
  mesh.onNodeTimeAdjusted([this](int32_t offset) {
    if (timeAdjustedCallback) timeAdjustedCallback(offset);
  });

  started = true;
}

void UPAMesh::loop() {
  if (!started) {
    return;
  }

  mesh.update();
  loopBridgeAnnounce();
}

bool UPAMesh::sendToBridge(const String& msg) {
  if (!started || role != UPA_MESH_NODE) {
    return false;
  }

  if (bridgeNodeId != 0 && mesh.isConnected(bridgeNodeId)) {
    return mesh.sendSingle(bridgeNodeId, msg);
  }

  return mesh.sendBroadcast(msg);
}

bool UPAMesh::sendBroadcast(const String& msg) {
  if (!started) {
    return false;
  }

  return mesh.sendBroadcast(msg);
}

bool UPAMesh::sendSingle(uint32_t target, const String& msg) {
  if (!started) {
    return false;
  }

  return mesh.sendSingle(target, msg);
}

void UPAMesh::onReceive(UPAMeshReceiveCallback callback) {
  receiveCallback = callback;
}

void UPAMesh::onNewConnection(UPAMeshConnectionCallback callback) {
  newConnectionCallback = callback;
}

void UPAMesh::onDroppedConnection(UPAMeshConnectionCallback callback) {
  droppedConnectionCallback = callback;
}

void UPAMesh::onChangedConnections(UPAMeshChangedConnectionsCallback callback) {
  changedConnectionsCallback = callback;
}

void UPAMesh::onNodeDelayReceived(UPAMeshDelayCallback callback) {
  nodeDelayCallback = callback;
}

void UPAMesh::onNodeTimeAdjusted(UPAMeshTimeAdjustedCallback callback) {
  timeAdjustedCallback = callback;
}

void UPAMesh::setDebugMsgTypes(uint16_t types) {
  mesh.setDebugMsgTypes(types);
}

void UPAMesh::setHostname(const char* hostname) {
  mesh.setHostname(hostname);
}

UPAMeshRole UPAMesh::getRole() const {
  return role;
}

bool UPAMesh::isBridgeConnected() {
  return role == UPA_MESH_NODE && bridgeNodeId != 0 && mesh.isConnected(bridgeNodeId);
}

uint32_t UPAMesh::getBridgeNodeId() const {
  return bridgeNodeId;
}

uint32_t UPAMesh::getNodeId() {
  return mesh.getNodeId();
}

std::list<uint32_t> UPAMesh::getNodeList(bool includeSelf) {
  return mesh.getNodeList(includeSelf);
}

bool UPAMesh::isConnected(uint32_t nodeId) {
  return mesh.isConnected(nodeId);
}

uint32_t UPAMesh::getNodeTime() {
  return mesh.getNodeTime();
}

bool UPAMesh::startDelayMeas(uint32_t nodeId) {
  return mesh.startDelayMeas(nodeId);
}

painlessMesh& UPAMesh::getMesh() {
  return mesh;
}

void UPAMesh::handleReceive(uint32_t from, String& msg) {
  if (msg == announceMessage) {
    if (role == UPA_MESH_NODE) {
      bridgeNodeId = from;
    }
    return;
  }

  if (receiveCallback) {
    receiveCallback(from, msg);
  }
}

void UPAMesh::handleNewConnection(uint32_t nodeId) {
  if (newConnectionCallback) {
    newConnectionCallback(nodeId);
  }
}

void UPAMesh::handleDroppedConnection(uint32_t nodeId) {
  if (role == UPA_MESH_NODE && nodeId == bridgeNodeId) {
    bridgeNodeId = 0;
  }

  if (droppedConnectionCallback) {
    droppedConnectionCallback(nodeId);
  }
}

void UPAMesh::handleChangedConnections() {
  if (changedConnectionsCallback) {
    changedConnectionsCallback();
  }
}

void UPAMesh::loopBridgeAnnounce() {
  if (role != UPA_MESH_BRIDGE || announceIntervalMs == 0) {
    return;
  }

  unsigned long now = millis();
  if (lastAnnounceAt == 0 || now - lastAnnounceAt >= announceIntervalMs) {
    mesh.sendBroadcast(announceMessage);
    lastAnnounceAt = now;
  }
}
