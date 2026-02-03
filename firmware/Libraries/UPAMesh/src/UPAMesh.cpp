#include "UPAMesh.h"

UPAMesh::UPAMesh(Role role, const char* deviceId, const char* prefix, const char* password, uint16_t port, uint8_t channel)
    : _role(role), _deviceId(deviceId), _prefix(prefix), _password(password), _port(port), _channel(channel),
      _periodicData{DynamicJsonDocument(kDataCapacity), DynamicJsonDocument(kDataCapacity), DynamicJsonDocument(kDataCapacity),
                    DynamicJsonDocument(kDataCapacity), DynamicJsonDocument(kDataCapacity), DynamicJsonDocument(kDataCapacity),
                    DynamicJsonDocument(kDataCapacity)},
      _outDoc(kDataCapacity + kEnvelopeExtra), _nextMsgId(1), _lastHeartbeatMs(0), _lastTimeOffset(0), _timeSynced(false) {
    for (size_t i = 0; i < kMsgTypeCount; ++i) {
        _periodicInterval[i] = 0;
        _periodicLastMs[i] = 0;
        _periodicEnabled[i] = false;
        _periodicHasData[i] = false;
    }
    _lastPath.hopCount = 0;
    _lastPath.originNode = 0;
    _lastPath.originMsgId = 0;
    _lastPath.receivedAt = 0;
    _lastAckTrace.msgId = 0;
    _lastAckTrace.originNode = 0;
    _lastAckTrace.targetNode = 0;
    _lastAckTrace.totalRttMs = 0;
    _lastAckTrace.receivedAt = 0;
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
        appendToPath(_outDoc);
        String payload;
        serializeJson(_outDoc, payload);
        _mesh.sendBroadcast(payload);
        _periodicLastMs[i] = now;
    }

    processRetries();
    processQueue();
    processHeartbeat();
    processBroadcasts();
}

void UPAMesh::setConfig(const ReliabilityConfig& config) {
    _config = config;
}

ReliabilityConfig UPAMesh::getConfig() const {
    return _config;
}

void UPAMesh::onReceive(const ReceiveCallback& cb) {
    _receiveCb = cb;
}

void UPAMesh::onNodeConnected(const ConnectionCallback& cb) {
    _connectedCb = cb;
}

void UPAMesh::onNodeDisconnected(const ConnectionCallback& cb) {
    _disconnectedCb = cb;
}

void UPAMesh::onChangedConnections(const ChangedCallback& cb) {
    _changedCb = cb;
}

void UPAMesh::onDelivery(const DeliveryCallback& cb) {
    _globalDeliveryCb = cb;
}

void UPAMesh::onPathReceived(const PathCallback& cb) {
    _pathCb = cb;
}

void UPAMesh::onTimeSync(const TimeSyncCallback& cb) {
    _timeSyncCb = cb;
}

void UPAMesh::onAckTrace(const AckTraceCallback& cb) {
    _ackTraceCb = cb;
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

bool UPAMesh::setPeriodicData(MsgType type, const JsonDocument& data) {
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

void UPAMesh::initMesh() {
    _mesh.setDebugMsgTypes(_config.debugMsgTypes > 0 ? _config.debugMsgTypes : (ERROR | STARTUP));
    _mesh.init(_prefix, _password, &_scheduler, _port, WIFI_AP_STA, _channel);

    if (_role == Role::Gateway) {
        _mesh.setRoot(true);
        _mesh.setContainsRoot(true);
    } else {
        _mesh.setContainsRoot(true);
    }

    _mesh.onReceive([this](uint32_t from, String& msg) { 
        handleReceive(from, msg); 
    });

    _mesh.onNewConnection([this](uint32_t nid) {
        ensureNodeStats(nid);
        markNodeSeen(nid);
        flushQueue(nid);
        if (_connectedCb) _connectedCb(nid);
    });

    _mesh.onDroppedConnection([this](uint32_t nid) {
        if (_disconnectedCb) _disconnectedCb(nid);
    });

    _mesh.onChangedConnections([this]() {
        if (_changedCb) _changedCb();
    });

    _mesh.onNodeTimeAdjusted([this](int32_t offset) {
        _lastTimeOffset = offset;
        _timeSynced = true;
        if (_timeSyncCb) {
            _timeSyncCb(offset);
        }
    });
}

uint32_t UPAMesh::nodeId() {
    return _mesh.getNodeId();
}

const char* UPAMesh::deviceId() const {
    return _deviceId;
}

Role UPAMesh::role() const {
    return _role;
}

std::list<uint32_t> UPAMesh::getNodeList(bool includeSelf) {
    return _mesh.getNodeList(includeSelf);
}

bool UPAMesh::isConnected(uint32_t targetId) {
    return _mesh.isConnected(targetId);
}

size_t UPAMesh::nodeCount() {
    return _mesh.getNodeList().size();
}

String UPAMesh::topologyJson(bool pretty) {
    return _mesh.subConnectionJson(pretty);
}
