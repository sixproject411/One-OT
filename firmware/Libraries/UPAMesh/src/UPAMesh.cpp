#include "UPAMesh.h"

UPAMesh::UPAMesh(Role role, const char* deviceId, const char* prefix, const char* password, uint16_t port, uint8_t channel)
    : _role(role), _deviceId(deviceId), _prefix(prefix), _password(password), _port(port), _channel(channel),
      _periodicData{DynamicJsonDocument(kDataCapacity), DynamicJsonDocument(kDataCapacity), DynamicJsonDocument(kDataCapacity),
                    DynamicJsonDocument(kDataCapacity), DynamicJsonDocument(kDataCapacity), DynamicJsonDocument(kDataCapacity),
                    DynamicJsonDocument(kDataCapacity)},
      _outDoc(kDataCapacity + kEnvelopeExtra), _nextMsgId(1), _lastHeartbeatMs(0) {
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

    processRetries();
    processQueue();
    processHeartbeat();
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

uint32_t UPAMesh::send(uint32_t to, MsgType type, const JsonDocument& data, DeliveryCallback onDelivery) {
    if (type == MsgType::Unknown || type == MsgType::Ack || type == MsgType::Pong) {
        return 0;
    }

    uint32_t msgId = generateMsgId();
    _outDoc.clear();
    buildEnvelope(type, data, _outDoc, msgId, true);
    String payload;
    serializeJson(_outDoc, payload);

    if (_pendingMessages.size() >= _config.maxPendingMessages) {
        QueuedMessage qm;
        qm.msgId = msgId;
        qm.targetNode = to;
        qm.type = type;
        qm.payload = payload;
        qm.queuedAt = millis();
        qm.callback = onDelivery;

        if (_messageQueue.size() < _config.maxQueueSize) {
            _messageQueue.push_back(qm);
            triggerDeliveryCallback(msgId, to, DeliveryStatus::Queued, onDelivery);
        } else {
            triggerDeliveryCallback(msgId, to, DeliveryStatus::Failed, onDelivery);
            updateNodeStats(to, true, false, false, true);
            return 0;
        }
        return msgId;
    }

    PendingMessage pm;
    pm.msgId = msgId;
    pm.targetNode = to;
    pm.type = type;
    pm.payload = payload;
    pm.sentAt = millis();
    pm.nextRetryAt = pm.sentAt + calculateTimeout(0);
    pm.retryCount = 0;
    pm.acknowledged = false;
    pm.callback = onDelivery;

    bool sent = sendRaw(to, payload);
    if (sent) {
        _pendingMessages[msgId] = pm;
        updateNodeStats(to, true, false, false, false);
        triggerDeliveryCallback(msgId, to, DeliveryStatus::Sent, onDelivery);
    } else {
        QueuedMessage qm;
        qm.msgId = msgId;
        qm.targetNode = to;
        qm.type = type;
        qm.payload = payload;
        qm.queuedAt = millis();
        qm.callback = onDelivery;

        if (_messageQueue.size() < _config.maxQueueSize) {
            _messageQueue.push_back(qm);
            triggerDeliveryCallback(msgId, to, DeliveryStatus::Queued, onDelivery);
        } else {
            triggerDeliveryCallback(msgId, to, DeliveryStatus::Failed, onDelivery);
            updateNodeStats(to, true, false, false, true);
        }
    }

    return msgId;
}

uint32_t UPAMesh::broadcast(MsgType type, const JsonDocument& data, DeliveryCallback onDelivery) {
    if (type == MsgType::Unknown || type == MsgType::Ack || type == MsgType::Pong) {
        return 0;
    }

    uint32_t msgId = generateMsgId();
    _outDoc.clear();
    buildEnvelope(type, data, _outDoc, msgId, false);
    String payload;
    serializeJson(_outDoc, payload);

    bool sent = broadcastRaw(payload);
    if (sent) {
        triggerDeliveryCallback(msgId, 0, DeliveryStatus::Sent, onDelivery);
    }
    return msgId;
}

bool UPAMesh::sendDirect(uint32_t to, MsgType type, const JsonDocument& data) {
    if (type == MsgType::Unknown) {
        return false;
    }
    _outDoc.clear();
    buildEnvelope(type, data, _outDoc);
    String payload;
    serializeJson(_outDoc, payload);
    return sendRaw(to, payload);
}

bool UPAMesh::broadcastDirect(MsgType type, const JsonDocument& data) {
    if (type == MsgType::Unknown) {
        return false;
    }
    _outDoc.clear();
    buildEnvelope(type, data, _outDoc);
    String payload;
    serializeJson(_outDoc, payload);
    return broadcastRaw(payload);
}

size_t UPAMesh::getQueueSize(uint32_t nodeId) {
    if (nodeId == 0) {
        return _messageQueue.size();
    }
    size_t count = 0;
    for (const auto& qm : _messageQueue) {
        if (qm.targetNode == nodeId) {
            count++;
        }
    }
    return count;
}

bool UPAMesh::flushQueue(uint32_t nodeId) {
    std::vector<QueuedMessage> remaining;
    bool flushed = false;

    for (auto& qm : _messageQueue) {
        if (nodeId == 0 || qm.targetNode == nodeId) {
            if (_pendingMessages.size() < _config.maxPendingMessages) {
                PendingMessage pm;
                pm.msgId = qm.msgId;
                pm.targetNode = qm.targetNode;
                pm.type = qm.type;
                pm.payload = qm.payload;
                pm.sentAt = millis();
                pm.nextRetryAt = pm.sentAt + calculateTimeout(0);
                pm.retryCount = 0;
                pm.acknowledged = false;
                pm.callback = qm.callback;

                bool sent = sendRaw(qm.targetNode, qm.payload);
                if (sent) {
                    _pendingMessages[qm.msgId] = pm;
                    updateNodeStats(qm.targetNode, true, false, false, false);
                    triggerDeliveryCallback(qm.msgId, qm.targetNode, DeliveryStatus::Sent, qm.callback);
                    flushed = true;
                } else {
                    remaining.push_back(qm);
                }
            } else {
                remaining.push_back(qm);
            }
        } else {
            remaining.push_back(qm);
        }
    }

    _messageQueue = remaining;
    return flushed;
}

bool UPAMesh::clearQueue(uint32_t nodeId) {
    if (nodeId == 0) {
        for (auto& qm : _messageQueue) {
            triggerDeliveryCallback(qm.msgId, qm.targetNode, DeliveryStatus::Failed, qm.callback);
        }
        _messageQueue.clear();
        return true;
    }

    std::vector<QueuedMessage> remaining;
    for (auto& qm : _messageQueue) {
        if (qm.targetNode == nodeId) {
            triggerDeliveryCallback(qm.msgId, qm.targetNode, DeliveryStatus::Failed, qm.callback);
        } else {
            remaining.push_back(qm);
        }
    }
    _messageQueue = remaining;
    return true;
}

size_t UPAMesh::getPendingCount() {
    return _pendingMessages.size();
}

NodeStats UPAMesh::getNodeStats(uint32_t nodeId) {
    ensureNodeStats(nodeId);
    return _nodeStats[nodeId];
}

NetworkStats UPAMesh::getNetworkStats() {
    NetworkStats ns;
    ns.totalNodes = _nodeStats.size();
    ns.activeNodes = 0;
    ns.deadNodes = 0;
    ns.totalMessagesSent = 0;
    ns.totalMessagesDelivered = 0;
    ns.totalMessagesFailed = 0;
    ns.totalMessagesQueued = _messageQueue.size();
    ns.overallDeliveryRate = 0.0f;
    ns.avgNetworkLatency = 0.0f;

    uint32_t now = millis();
    float totalLatency = 0.0f;
    uint32_t latencyCount = 0;

    for (auto& kv : _nodeStats) {
        ns.totalMessagesSent += kv.second.messagesSent;
        ns.totalMessagesDelivered += kv.second.messagesAcked;
        ns.totalMessagesFailed += kv.second.messagesFailed;

        if (now - kv.second.lastSeen < _config.deadNodeThresholdMs) {
            ns.activeNodes++;
        } else {
            ns.deadNodes++;
        }

        if (kv.second.avgLatencyMs > 0) {
            totalLatency += kv.second.avgLatencyMs;
            latencyCount++;
        }
    }

    if (ns.totalMessagesSent > 0) {
        ns.overallDeliveryRate = (float)ns.totalMessagesDelivered / (float)ns.totalMessagesSent;
    }

    if (latencyCount > 0) {
        ns.avgNetworkLatency = totalLatency / latencyCount;
    }

    return ns;
}

String UPAMesh::statsToJson(bool pretty) {
    DynamicJsonDocument doc(2048);

    NetworkStats ns = getNetworkStats();
    doc["network"]["totalNodes"] = ns.totalNodes;
    doc["network"]["activeNodes"] = ns.activeNodes;
    doc["network"]["deadNodes"] = ns.deadNodes;
    doc["network"]["totalSent"] = ns.totalMessagesSent;
    doc["network"]["totalDelivered"] = ns.totalMessagesDelivered;
    doc["network"]["totalFailed"] = ns.totalMessagesFailed;
    doc["network"]["totalQueued"] = ns.totalMessagesQueued;
    doc["network"]["deliveryRate"] = ns.overallDeliveryRate;
    doc["network"]["avgLatencyMs"] = ns.avgNetworkLatency;

    JsonArray nodes = doc.createNestedArray("nodes");
    for (auto& kv : _nodeStats) {
        JsonObject node = nodes.createNestedObject();
        node["nodeId"] = kv.second.nodeId;
        node["sent"] = kv.second.messagesSent;
        node["received"] = kv.second.messagesReceived;
        node["acked"] = kv.second.messagesAcked;
        node["failed"] = kv.second.messagesFailed;
        node["lastSeen"] = kv.second.lastSeen;
        node["avgLatencyMs"] = kv.second.avgLatencyMs;
        node["packetLoss"] = kv.second.packetLossRate;

        const char* qualityStr = "unknown";
        switch (kv.second.quality) {
            case ConnectionQuality::Excellent: qualityStr = "excellent"; break;
            case ConnectionQuality::Good: qualityStr = "good"; break;
            case ConnectionQuality::Fair: qualityStr = "fair"; break;
            case ConnectionQuality::Poor: qualityStr = "poor"; break;
            case ConnectionQuality::Dead: qualityStr = "dead"; break;
        }
        node["quality"] = qualityStr;
    }

    doc["pending"] = _pendingMessages.size();
    doc["queued"] = _messageQueue.size();

    String result;
    if (pretty) {
        serializeJsonPretty(doc, result);
    } else {
        serializeJson(doc, result);
    }
    return result;
}

void UPAMesh::resetStats() {
    _nodeStats.clear();
}

ConnectionQuality UPAMesh::getNodeQuality(uint32_t nodeId) {
    ensureNodeStats(nodeId);
    return _nodeStats[nodeId].quality;
}

bool UPAMesh::isNodeAlive(uint32_t nodeId) {
    if (_nodeStats.find(nodeId) == _nodeStats.end()) {
        return false;
    }
    uint32_t now = millis();
    return (now - _nodeStats[nodeId].lastSeen) < _config.deadNodeThresholdMs;
}

std::vector<uint32_t> UPAMesh::getDeadNodes() {
    std::vector<uint32_t> dead;
    uint32_t now = millis();
    for (auto& kv : _nodeStats) {
        if ((now - kv.second.lastSeen) >= _config.deadNodeThresholdMs) {
            dead.push_back(kv.first);
        }
    }
    return dead;
}

std::vector<uint32_t> UPAMesh::getAliveNodes() {
    std::vector<uint32_t> alive;
    uint32_t now = millis();
    for (auto& kv : _nodeStats) {
        if ((now - kv.second.lastSeen) < _config.deadNodeThresholdMs) {
            alive.push_back(kv.first);
        }
    }
    return alive;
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

void UPAMesh::initMesh() {
    _mesh.setDebugMsgTypes(ERROR | STARTUP);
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
}

void UPAMesh::handleReceive(uint32_t from, String& msg) {
    DynamicJsonDocument doc(kDataCapacity);
    DeserializationError err = deserializeJson(doc, msg);
    if (err) {
        return;
    }

    markNodeSeen(from);
    updateNodeStats(from, false, true, false, false);

    MsgType type = parseType(doc["type"] | "");
    uint32_t msgId = doc["msgId"] | 0;
    bool needsAck = doc["needsAck"] | false;

    if (type == MsgType::Ack) {
        uint32_t ackMsgId = doc["ackMsgId"] | 0;
        handleAck(from, ackMsgId);
        return;
    }

    if (type == MsgType::Ping) {
        handlePing(from, msgId);
        return;
    }

    if (type == MsgType::Pong) {
        uint32_t originalPingId = doc["pingMsgId"] | 0;
        handlePong(from, msgId, originalPingId);
        return;
    }

    if (msgId > 0 && needsAck) {
        if (isDuplicateMessage(msgId)) {
            sendAckFor(from, msgId);
            return;
        }
        addProcessedMsgId(msgId);
        sendAckFor(from, msgId);
    }

    if (_receiveCb) {
        _receiveCb(type, from, doc);
    }
}

void UPAMesh::processRetries() {
    uint32_t now = millis();
    std::vector<uint32_t> toRemove;

    for (auto& kv : _pendingMessages) {
        PendingMessage& pm = kv.second;

        if (pm.acknowledged) {
            toRemove.push_back(kv.first);
            continue;
        }

        if (now < pm.nextRetryAt) {
            continue;
        }

        if (pm.retryCount >= _config.maxRetries) {
            triggerDeliveryCallback(pm.msgId, pm.targetNode, DeliveryStatus::Failed, pm.callback);
            updateNodeStats(pm.targetNode, false, false, false, true);

            if (_messageQueue.size() < _config.maxQueueSize) {
                QueuedMessage qm;
                qm.msgId = pm.msgId;
                qm.targetNode = pm.targetNode;
                qm.type = pm.type;
                qm.payload = pm.payload;
                qm.queuedAt = now;
                qm.callback = pm.callback;
                _messageQueue.push_back(qm);
            }

            toRemove.push_back(kv.first);
            continue;
        }

        bool sent = sendRaw(pm.targetNode, pm.payload);
        if (sent) {
            pm.retryCount++;
            pm.nextRetryAt = now + calculateTimeout(pm.retryCount);
        } else {
            pm.nextRetryAt = now + calculateTimeout(pm.retryCount);
        }
    }

    for (uint32_t id : toRemove) {
        _pendingMessages.erase(id);
    }
}

void UPAMesh::processQueue() {
    if (_messageQueue.empty()) {
        return;
    }

    if (_pendingMessages.size() >= _config.maxPendingMessages) {
        return;
    }

    auto nodeList = _mesh.getNodeList();
    std::vector<QueuedMessage> remaining;

    for (auto& qm : _messageQueue) {
        bool nodeOnline = false;
        for (auto nid : nodeList) {
            if (nid == qm.targetNode) {
                nodeOnline = true;
                break;
            }
        }

        if (nodeOnline && _pendingMessages.size() < _config.maxPendingMessages) {
            PendingMessage pm;
            pm.msgId = qm.msgId;
            pm.targetNode = qm.targetNode;
            pm.type = qm.type;
            pm.payload = qm.payload;
            pm.sentAt = millis();
            pm.nextRetryAt = pm.sentAt + calculateTimeout(0);
            pm.retryCount = 0;
            pm.acknowledged = false;
            pm.callback = qm.callback;

            bool sent = sendRaw(qm.targetNode, qm.payload);
            if (sent) {
                _pendingMessages[qm.msgId] = pm;
                updateNodeStats(qm.targetNode, true, false, false, false);
                triggerDeliveryCallback(qm.msgId, qm.targetNode, DeliveryStatus::Sent, qm.callback);
            } else {
                remaining.push_back(qm);
            }
        } else {
            remaining.push_back(qm);
        }
    }

    _messageQueue = remaining;
}

void UPAMesh::processHeartbeat() {
    if (!_config.enableHeartbeat) {
        return;
    }

    uint32_t now = millis();
    if (now - _lastHeartbeatMs < _config.heartbeatIntervalMs) {
        return;
    }

    _lastHeartbeatMs = now;

    auto nodeList = _mesh.getNodeList();
    for (uint32_t nid : nodeList) {
        ensureNodeStats(nid);
        NodeStats& ns = _nodeStats[nid];

        if (now - ns.lastSeen > _config.heartbeatIntervalMs) {
            uint32_t pingId = generateMsgId();
            DynamicJsonDocument pingData(64);
            pingData["pingId"] = pingId;

            _outDoc.clear();
            buildEnvelope(MsgType::Ping, pingData, _outDoc, pingId, false);
            String payload;
            serializeJson(_outDoc, payload);

            if (sendRaw(nid, payload)) {
                ns.lastPingSent = now;
            }
        }
    }
}

void UPAMesh::sendAckFor(uint32_t to, uint32_t ackMsgId) {
    DynamicJsonDocument ackData(64);
    ackData["ackMsgId"] = ackMsgId;

    _outDoc.clear();
    _outDoc["type"] = "ack";
    _outDoc["role"] = roleLabel();
    _outDoc["deviceId"] = _deviceId;
    _outDoc["nodeId"] = _mesh.getNodeId();
    _outDoc["ts"] = millis();
    _outDoc["ackMsgId"] = ackMsgId;

    String payload;
    serializeJson(_outDoc, payload);
    sendRaw(to, payload);
}

void UPAMesh::handleAck(uint32_t from, uint32_t ackMsgId) {
    if (_pendingMessages.find(ackMsgId) == _pendingMessages.end()) {
        return;
    }

    PendingMessage& pm = _pendingMessages[ackMsgId];
    pm.acknowledged = true;

    uint32_t rtt = millis() - pm.sentAt;
    updateLatency(from, rtt);
    updateNodeStats(from, false, false, true, false);

    triggerDeliveryCallback(pm.msgId, pm.targetNode, DeliveryStatus::Delivered, pm.callback);

    _pendingMessages.erase(ackMsgId);
}

void UPAMesh::handlePing(uint32_t from, uint32_t pingMsgId) {
    DynamicJsonDocument pongData(64);
    pongData["pingMsgId"] = pingMsgId;

    _outDoc.clear();
    _outDoc["type"] = "pong";
    _outDoc["role"] = roleLabel();
    _outDoc["deviceId"] = _deviceId;
    _outDoc["nodeId"] = _mesh.getNodeId();
    _outDoc["ts"] = millis();
    _outDoc["pingMsgId"] = pingMsgId;

    String payload;
    serializeJson(_outDoc, payload);
    sendRaw(from, payload);
}

void UPAMesh::handlePong(uint32_t from, uint32_t pongMsgId, uint32_t originalPingId) {
    (void)pongMsgId;

    ensureNodeStats(from);
    NodeStats& ns = _nodeStats[from];

    if (ns.lastPingSent > 0) {
        uint32_t rtt = millis() - ns.lastPingSent;
        updateLatency(from, rtt);
        ns.lastPongReceived = millis();
    }
}

uint32_t UPAMesh::generateMsgId() {
    uint32_t id = _nextMsgId++;
    if (_nextMsgId == 0) {
        _nextMsgId = 1;
    }
    return id;
}

uint32_t UPAMesh::calculateTimeout(uint8_t retryCount) {
    if (!_config.exponentialBackoff) {
        return _config.baseTimeoutMs;
    }

    float multiplier = 1.0f;
    for (uint8_t i = 0; i < retryCount; i++) {
        multiplier *= _config.backoffMultiplier;
    }

    uint32_t jitter = random(0, _config.baseTimeoutMs / 4);
    uint32_t timeout = (uint32_t)(_config.baseTimeoutMs * multiplier) + jitter;

    if (timeout > _config.maxBackoffMs) {
        timeout = _config.maxBackoffMs;
    }

    return timeout;
}

void UPAMesh::buildEnvelope(MsgType type, const JsonDocument& data, JsonDocument& out, uint32_t msgId, bool needsAck) {
    out["type"] = typeLabel(type);
    out["role"] = roleLabel();
    out["deviceId"] = _deviceId;
    out["nodeId"] = _mesh.getNodeId();
    out["ts"] = millis();

    if (msgId > 0) {
        out["msgId"] = msgId;
    }

    if (needsAck) {
        out["needsAck"] = true;
    }

    out["data"].set(data);
}

bool UPAMesh::sendRaw(uint32_t to, const String& payload) {
    return _mesh.sendSingle(to, payload);
}

bool UPAMesh::broadcastRaw(const String& payload) {
    return _mesh.sendBroadcast(payload);
}

void UPAMesh::updateNodeStats(uint32_t nodeId, bool sent, bool received, bool acked, bool failed) {
    ensureNodeStats(nodeId);
    NodeStats& ns = _nodeStats[nodeId];

    if (sent) ns.messagesSent++;
    if (received) ns.messagesReceived++;
    if (acked) ns.messagesAcked++;
    if (failed) ns.messagesFailed++;

    recalculateNodeQuality(nodeId);
}

void UPAMesh::updateLatency(uint32_t nodeId, uint32_t rttMs) {
    ensureNodeStats(nodeId);
    NodeStats& ns = _nodeStats[nodeId];

    if (ns.avgLatencyMs == 0) {
        ns.avgLatencyMs = (float)rttMs;
    } else {
        ns.avgLatencyMs = 0.8f * ns.avgLatencyMs + 0.2f * (float)rttMs;
    }

    recalculateNodeQuality(nodeId);
}

void UPAMesh::recalculateNodeQuality(uint32_t nodeId) {
    ensureNodeStats(nodeId);
    NodeStats& ns = _nodeStats[nodeId];

    if (ns.messagesSent > 0) {
        ns.packetLossRate = (float)ns.messagesFailed / (float)ns.messagesSent;
    } else {
        ns.packetLossRate = 0.0f;
    }

    uint32_t now = millis();
    if (now - ns.lastSeen > _config.deadNodeThresholdMs) {
        ns.quality = ConnectionQuality::Dead;
        return;
    }

    if (ns.packetLossRate < 0.05f && ns.avgLatencyMs < 100.0f) {
        ns.quality = ConnectionQuality::Excellent;
    } else if (ns.packetLossRate < 0.15f && ns.avgLatencyMs < 300.0f) {
        ns.quality = ConnectionQuality::Good;
    } else if (ns.packetLossRate < 0.30f && ns.avgLatencyMs < 500.0f) {
        ns.quality = ConnectionQuality::Fair;
    } else {
        ns.quality = ConnectionQuality::Poor;
    }
}

void UPAMesh::markNodeSeen(uint32_t nodeId) {
    ensureNodeStats(nodeId);
    _nodeStats[nodeId].lastSeen = millis();
}

void UPAMesh::ensureNodeStats(uint32_t nodeId) {
    if (_nodeStats.find(nodeId) == _nodeStats.end()) {
        NodeStats ns;
        ns.nodeId = nodeId;
        ns.messagesSent = 0;
        ns.messagesReceived = 0;
        ns.messagesAcked = 0;
        ns.messagesFailed = 0;
        ns.lastSeen = millis();
        ns.lastPingSent = 0;
        ns.lastPongReceived = 0;
        ns.avgLatencyMs = 0.0f;
        ns.packetLossRate = 0.0f;
        ns.quality = ConnectionQuality::Good;
        _nodeStats[nodeId] = ns;
    }
}

bool UPAMesh::isDuplicateMessage(uint32_t msgId) {
    for (uint32_t id : _processedMsgIds) {
        if (id == msgId) {
            return true;
        }
    }
    return false;
}

void UPAMesh::addProcessedMsgId(uint32_t msgId) {
    _processedMsgIds.push_back(msgId);
    while (_processedMsgIds.size() > UPA_MAX_PROCESSED_IDS) {
        _processedMsgIds.erase(_processedMsgIds.begin());
    }
}

void UPAMesh::triggerDeliveryCallback(uint32_t msgId, uint32_t targetNode, DeliveryStatus status, DeliveryCallback specificCb) {
    if (specificCb) {
        specificCb(msgId, targetNode, status);
    }
    if (_globalDeliveryCb) {
        _globalDeliveryCb(msgId, targetNode, status);
    }
}

const char* UPAMesh::typeLabel(MsgType type) {
    switch (type) {
        case MsgType::Status: return "status";
        case MsgType::Control: return "control";
        case MsgType::Hello: return "hello";
        case MsgType::Ack: return "ack";
        case MsgType::Event: return "event";
        case MsgType::Ping: return "ping";
        case MsgType::Pong: return "pong";
        default: return "unknown";
    }
}

MsgType UPAMesh::parseType(const char* type) {
    if (!type || type[0] == '\0') {
        return MsgType::Unknown;
    }
    if (strcmp(type, "status") == 0) return MsgType::Status;
    if (strcmp(type, "control") == 0) return MsgType::Control;
    if (strcmp(type, "hello") == 0) return MsgType::Hello;
    if (strcmp(type, "ack") == 0) return MsgType::Ack;
    if (strcmp(type, "event") == 0) return MsgType::Event;
    if (strcmp(type, "ping") == 0) return MsgType::Ping;
    if (strcmp(type, "pong") == 0) return MsgType::Pong;
    return MsgType::Unknown;
}

int8_t UPAMesh::typeIndex(MsgType type) {
    switch (type) {
        case MsgType::Status: return 0;
        case MsgType::Control: return 1;
        case MsgType::Hello: return 2;
        case MsgType::Ack: return 3;
        case MsgType::Event: return 4;
        case MsgType::Ping: return 5;
        case MsgType::Pong: return 6;
        default: return -1;
    }
}

MsgType UPAMesh::indexType(size_t index) {
    switch (index) {
        case 0: return MsgType::Status;
        case 1: return MsgType::Control;
        case 2: return MsgType::Hello;
        case 3: return MsgType::Ack;
        case 4: return MsgType::Event;
        case 5: return MsgType::Ping;
        case 6: return MsgType::Pong;
        default: return MsgType::Unknown;
    }
}

const char* UPAMesh::roleLabel() const {
    switch (_role) {
        case Role::Node: return "node";
        case Role::Gateway: return "gateway";
        case Role::Repeater: return "repeater";
        default: return "node";
    }
}
