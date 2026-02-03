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

uint32_t UPAMesh::send(uint32_t to, MsgType type, const JsonDocument& data, DeliveryCallback onDelivery) {
    if (type == MsgType::Unknown || type == MsgType::Ack || type == MsgType::Pong) {
        return 0;
    }

    uint32_t msgId = generateMsgId();
    _outDoc.clear();
    buildEnvelope(type, data, _outDoc, msgId, true, to);
    appendToPath(_outDoc);
    String payload;
    serializeJson(_outDoc, payload);

    uint8_t expectedHops = _config.defaultExpectedHops;
    if (_nodePathHistory.find(to) != _nodePathHistory.end()) {
        expectedHops = _nodePathHistory[to].hopCount;
    }

    if (_pendingMessages.size() >= _config.maxPendingMessages) {
        QueuedMessage qm;
        qm.msgId = msgId;
        qm.targetNode = to;
        qm.type = type;
        qm.payload = payload;
        qm.queuedAt = millis();
        qm.expiresAt = millis() + _config.queueMessageExpiryMs;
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
    pm.expectedHops = expectedHops;
    pm.nextRetryAt = pm.sentAt + calculateTimeout(to, 0);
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
        qm.expiresAt = millis() + _config.queueMessageExpiryMs;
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
    appendToPath(_outDoc);
    String payload;
    serializeJson(_outDoc, payload);

    bool sent = broadcastRaw(payload);
    if (sent) {
        triggerDeliveryCallback(msgId, 0, DeliveryStatus::Sent, onDelivery);
    }
    return msgId;
}

uint32_t UPAMesh::broadcastReliable(MsgType type, const JsonDocument& data, BroadcastResultCallback onResult) {
    if (type == MsgType::Unknown || type == MsgType::Ack || type == MsgType::Pong) {
        return 0;
    }

    if (_broadcastTrackers.size() >= UPA_MAX_BROADCASTS) {
        return 0;
    }

    uint32_t broadcastId = generateMsgId();
    auto nodeList = _mesh.getNodeList();

    if (nodeList.empty()) {
        return 0;
    }

    _outDoc.clear();
    buildEnvelope(type, data, _outDoc, broadcastId, true);
    _outDoc["bcId"] = broadcastId;
    appendToPath(_outDoc);
    String payload;
    serializeJson(_outDoc, payload);

    BroadcastTracker tracker;
    tracker.broadcastId = broadcastId;
    tracker.type = type;
    tracker.payload = payload;
    tracker.startedAt = millis();
    tracker.nextRetryAt = tracker.startedAt + calculateTimeoutForHops(_config.defaultExpectedHops, 0);
    tracker.retryRound = 0;
    tracker.callback = onResult;

    for (uint32_t nid : nodeList) {
        BroadcastNodeResult nr;
        nr.nodeId = nid;
        nr.delivered = false;
        nr.attempts = 1;
        nr.latencyMs = 0;
        tracker.nodeStatus[nid] = nr;
        sendRaw(nid, payload);
    }

    _broadcastTrackers[broadcastId] = tracker;
    return broadcastId;
}

bool UPAMesh::sendDirect(uint32_t to, MsgType type, const JsonDocument& data) {
    if (type == MsgType::Unknown) {
        return false;
    }
    _outDoc.clear();
    buildEnvelope(type, data, _outDoc, 0, false, to);
    appendToPath(_outDoc);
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
    appendToPath(_outDoc);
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
    uint32_t now = millis();

    for (auto& qm : _messageQueue) {
        if (now >= qm.expiresAt) {
            triggerDeliveryCallback(qm.msgId, qm.targetNode, DeliveryStatus::Failed, qm.callback);
            continue;
        }

        if (nodeId == 0 || qm.targetNode == nodeId) {
            if (_pendingMessages.size() < _config.maxPendingMessages) {
                PendingMessage pm;
                pm.msgId = qm.msgId;
                pm.targetNode = qm.targetNode;
                pm.type = qm.type;
                pm.payload = qm.payload;
                pm.sentAt = millis();
                pm.expectedHops = _config.defaultExpectedHops;
                pm.nextRetryAt = pm.sentAt + calculateTimeout(qm.targetNode, 0);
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

uint32_t UPAMesh::getNetworkTime() {
    return (uint32_t)(_mesh.getNodeTime() / 1000);
}

int32_t UPAMesh::getTimeOffset() {
    return _lastTimeOffset;
}

bool UPAMesh::isTimeSynced() {
    return _timeSynced;
}

AckTrace UPAMesh::getLastAckTrace() {
    return _lastAckTrace;
}

AckTrace UPAMesh::getAckTrace(uint32_t msgId) {
    for (const auto& trace : _ackTraceHistory) {
        if (trace.msgId == msgId) {
            return trace;
        }
    }
    AckTrace empty;
    empty.msgId = 0;
    empty.originNode = 0;
    empty.targetNode = 0;
    empty.totalRttMs = 0;
    empty.receivedAt = 0;
    return empty;
}

BroadcastResult UPAMesh::getBroadcastStatus(uint32_t broadcastId) {
    BroadcastResult result;
    result.broadcastId = broadcastId;
    result.totalNodes = 0;
    result.deliveredCount = 0;
    result.failedCount = 0;
    result.startedAt = 0;
    result.completedAt = 0;
    result.status = BroadcastStatus::Failed;

    if (_broadcastTrackers.find(broadcastId) == _broadcastTrackers.end()) {
        return result;
    }

    BroadcastTracker& tracker = _broadcastTrackers[broadcastId];
    result.startedAt = tracker.startedAt;
    result.totalNodes = tracker.nodeStatus.size();
    result.status = BroadcastStatus::InProgress;

    for (auto& kv : tracker.nodeStatus) {
        result.nodeResults.push_back(kv.second);
        if (kv.second.delivered) {
            result.deliveredCount++;
        }
    }

    result.failedCount = result.totalNodes - result.deliveredCount;
    return result;
}

bool UPAMesh::cancelBroadcast(uint32_t broadcastId) {
    if (_broadcastTrackers.find(broadcastId) == _broadcastTrackers.end()) {
        return false;
    }

    BroadcastTracker& tracker = _broadcastTrackers[broadcastId];

    BroadcastResult result;
    result.broadcastId = broadcastId;
    result.status = BroadcastStatus::Cancelled;
    result.totalNodes = tracker.nodeStatus.size();
    result.deliveredCount = 0;
    result.failedCount = 0;
    result.startedAt = tracker.startedAt;
    result.completedAt = millis();

    for (auto& kv : tracker.nodeStatus) {
        result.nodeResults.push_back(kv.second);
        if (kv.second.delivered) {
            result.deliveredCount++;
        } else {
            result.failedCount++;
        }
    }

    if (tracker.callback) {
        tracker.callback(result);
    }

    _broadcastTrackers.erase(broadcastId);
    return true;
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
    ns.totalRepeaters = _repeaterRegistry.size();
    ns.activeRepeaters = 0;
    ns.totalMessagesSent = 0;
    ns.totalMessagesDelivered = 0;
    ns.totalMessagesFailed = 0;
    ns.totalMessagesQueued = _messageQueue.size();
    ns.overallDeliveryRate = 0.0f;
    ns.avgNetworkLatency = 0.0f;
    ns.avgHopCount = 0.0f;

    uint32_t now = millis();
    float totalLatency = 0.0f;
    uint32_t latencyCount = 0;
    float totalHops = 0.0f;
    uint32_t hopCount = 0;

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

        if (kv.second.avgHopCount > 0) {
            totalHops += kv.second.avgHopCount;
            hopCount++;
        }
    }

    for (auto& kv : _repeaterRegistry) {
        if (now - kv.second.lastSeenInPath < _config.deadNodeThresholdMs) {
            ns.activeRepeaters++;
        }
    }

    if (ns.totalMessagesSent > 0) {
        ns.overallDeliveryRate = (float)ns.totalMessagesDelivered / (float)ns.totalMessagesSent;
    }

    if (latencyCount > 0) {
        ns.avgNetworkLatency = totalLatency / latencyCount;
    }

    if (hopCount > 0) {
        ns.avgHopCount = totalHops / hopCount;
    }

    return ns;
}

String UPAMesh::statsToJson(bool pretty) {
    DynamicJsonDocument doc(3072);

    NetworkStats ns = getNetworkStats();
    doc["network"]["totalNodes"] = ns.totalNodes;
    doc["network"]["activeNodes"] = ns.activeNodes;
    doc["network"]["deadNodes"] = ns.deadNodes;
    doc["network"]["totalRepeaters"] = ns.totalRepeaters;
    doc["network"]["activeRepeaters"] = ns.activeRepeaters;
    doc["network"]["totalSent"] = ns.totalMessagesSent;
    doc["network"]["totalDelivered"] = ns.totalMessagesDelivered;
    doc["network"]["totalFailed"] = ns.totalMessagesFailed;
    doc["network"]["totalQueued"] = ns.totalMessagesQueued;
    doc["network"]["deliveryRate"] = ns.overallDeliveryRate;
    doc["network"]["avgLatencyMs"] = ns.avgNetworkLatency;
    doc["network"]["avgHopCount"] = ns.avgHopCount;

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
        node["avgHopCount"] = kv.second.avgHopCount;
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

    JsonArray repeaters = doc.createNestedArray("repeaters");
    for (auto& kv : _repeaterRegistry) {
        JsonObject rep = repeaters.createNestedObject();
        rep["repeaterId"] = kv.second.repeaterId;
        rep["deviceId"] = kv.second.deviceId;
        rep["relayed"] = kv.second.messagesRelayed;
        rep["lastSeen"] = kv.second.lastSeenInPath;
        rep["avgHopPos"] = kv.second.avgHopPosition;
        rep["timesInPath"] = kv.second.timesInPath;
        rep["alive"] = kv.second.isAlive;

        const char* qualityStr = "unknown";
        switch (kv.second.quality) {
            case ConnectionQuality::Excellent: qualityStr = "excellent"; break;
            case ConnectionQuality::Good: qualityStr = "good"; break;
            case ConnectionQuality::Fair: qualityStr = "fair"; break;
            case ConnectionQuality::Poor: qualityStr = "poor"; break;
            case ConnectionQuality::Dead: qualityStr = "dead"; break;
        }
        rep["quality"] = qualityStr;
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
    _repeaterRegistry.clear();
    _nodePathHistory.clear();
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

PathInfo UPAMesh::getLastMessagePath() {
    return _lastPath;
}

PathInfo UPAMesh::getPathTo(uint32_t nodeId) {
    if (_nodePathHistory.find(nodeId) != _nodePathHistory.end()) {
        return _nodePathHistory[nodeId];
    }
    PathInfo empty;
    empty.hopCount = 0;
    empty.originNode = nodeId;
    return empty;
}

uint8_t UPAMesh::getHopCountTo(uint32_t nodeId) {
    if (_nodePathHistory.find(nodeId) != _nodePathHistory.end()) {
        return _nodePathHistory[nodeId].hopCount;
    }
    return _config.defaultExpectedHops;
}

String UPAMesh::pathToString(const PathInfo& path) {
    String result = "";
    for (size_t i = 0; i < path.nodes.size(); i++) {
        if (i > 0) {
            result += " -> ";
        }
        result += String(path.nodes[i]);
    }
    if (path.hopCount > 0) {
        result += " (" + String(path.hopCount) + " hops)";
    }
    return result;
}

std::vector<RepeaterInfo> UPAMesh::getAllRepeaters() {
    std::vector<RepeaterInfo> result;
    for (auto& kv : _repeaterRegistry) {
        result.push_back(kv.second);
    }
    return result;
}

RepeaterInfo UPAMesh::getRepeaterInfo(uint32_t repeaterId) {
    ensureRepeaterInfo(repeaterId);
    return _repeaterRegistry[repeaterId];
}

std::vector<uint32_t> UPAMesh::getDeadRepeaters() {
    std::vector<uint32_t> dead;
    uint32_t now = millis();
    for (auto& kv : _repeaterRegistry) {
        if ((now - kv.second.lastSeenInPath) >= _config.deadNodeThresholdMs) {
            dead.push_back(kv.first);
        }
    }
    return dead;
}

std::vector<uint32_t> UPAMesh::getAliveRepeaters() {
    std::vector<uint32_t> alive;
    uint32_t now = millis();
    for (auto& kv : _repeaterRegistry) {
        if ((now - kv.second.lastSeenInPath) < _config.deadNodeThresholdMs) {
            alive.push_back(kv.first);
        }
    }
    return alive;
}

size_t UPAMesh::getRepeaterCount() {
    return _repeaterRegistry.size();
}

bool UPAMesh::isRepeater(uint32_t nodeId) {
    return _repeaterRegistry.find(nodeId) != _repeaterRegistry.end();
}

String UPAMesh::repeatersToJson(bool pretty) {
    DynamicJsonDocument doc(2048);
    JsonArray arr = doc.to<JsonArray>();

    for (auto& kv : _repeaterRegistry) {
        JsonObject rep = arr.createNestedObject();
        rep["id"] = kv.second.repeaterId;
        rep["deviceId"] = kv.second.deviceId;
        rep["relayed"] = kv.second.messagesRelayed;
        rep["lastSeen"] = kv.second.lastSeenInPath;
        rep["avgHopPos"] = kv.second.avgHopPosition;
        rep["alive"] = kv.second.isAlive;
    }

    String result;
    if (pretty) {
        serializeJsonPretty(doc, result);
    } else {
        serializeJson(doc, result);
    }
    return result;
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

MemoryInfo UPAMesh::getMemoryInfo() const {
    MemoryInfo info;
    info.libraryUsage = getMemoryUsage();
#ifdef ESP32
    info.freeHeap = heap_caps_get_free_size(MALLOC_CAP_8BIT);
    info.largestFreeBlock = heap_caps_get_largest_free_block(MALLOC_CAP_8BIT);
#else
    info.freeHeap = ESP.getFreeHeap();
    info.largestFreeBlock = ESP.getMaxFreeBlockSize();
#endif
    if (info.largestFreeBlock > 0) {
        info.fragmentationRatio = (float)info.freeHeap / (float)info.largestFreeBlock;
    } else {
        info.fragmentationRatio = 0.0f;
    }
    return info;
}

size_t UPAMesh::getMemoryUsage() const {
    size_t total = 0;
    total += sizeof(UPAMesh);
    total += getPendingMessagesMemory();
    total += getQueueMemory();
    total += getStatsMemory();
    total += _processedMsgIds.size() * sizeof(uint32_t);
    total += _processedMsgIdSet.size() * sizeof(uint32_t) * 2;
    total += _ackTraceHistory.size() * sizeof(AckTrace);
    for (const auto& trace : _ackTraceHistory) {
        total += trace.hops.size() * sizeof(HopInfo);
    }
    total += _broadcastTrackers.size() * sizeof(BroadcastTracker);
    return total;
}

size_t UPAMesh::getPendingMessagesMemory() const {
    size_t total = 0;
    for (const auto& kv : _pendingMessages) {
        total += sizeof(PendingMessage);
        total += kv.second.payload.length();
    }
    return total;
}

size_t UPAMesh::getQueueMemory() const {
    size_t total = 0;
    for (const auto& qm : _messageQueue) {
        total += sizeof(QueuedMessage);
        total += qm.payload.length();
    }
    return total;
}

size_t UPAMesh::getStatsMemory() const {
    size_t total = 0;
    total += _nodeStats.size() * sizeof(NodeStats);
    total += _repeaterRegistry.size() * sizeof(RepeaterInfo);
    for (const auto& kv : _repeaterRegistry) {
        total += kv.second.deviceId.length();
    }
    total += _nodePathHistory.size() * sizeof(PathInfo);
    for (const auto& kv : _nodePathHistory) {
        total += kv.second.nodes.size() * sizeof(uint32_t);
    }
    return total;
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

void UPAMesh::handleReceive(uint32_t from, String& msg) {
    DynamicJsonDocument doc(kDataCapacity);
    DeserializationError err = deserializeJson(doc, msg);
    if (err) {
        return;
    }

    markNodeSeen(from);
    updateNodeStats(from, false, true, false, false);

    MsgType type = parseType(doc["type"] | "");
    Role senderRole = parseRole(doc["role"] | "");
    uint32_t msgId = doc["msgId"] | 0;
    bool needsAck = doc["needsAck"] | false;
    uint32_t originNode = doc["nodeId"] | from;
    uint32_t destNode = doc["dest"] | 0;

    JsonArray pathArr = doc["path"];

    PathInfo pathInfo;
    extractPathInfo(doc, pathInfo);

    if (pathInfo.hopCount > 0) {
        _lastPath = pathInfo;
        updatePathHistory(originNode, pathInfo);
        updateNodeHopCount(originNode, pathInfo.hopCount);

        if (_pathCb) {
            _pathCb(originNode, pathInfo);
        }
    }

    registerRepeaterFromPath(pathArr, doc);

    if (_role == Role::Repeater) {
        if (destNode != 0 && destNode != _mesh.getNodeId()) {
            handleRepeaterForward(destNode, doc);
            return;
        }
    }

    if (type == MsgType::Ack) {
        uint32_t ackMsgId = doc["ackMsgId"] | 0;
        uint32_t bcId = doc["bcId"] | 0;

        JsonArray hopTrace = doc["hopTrace"];
        if (!hopTrace.isNull() && hopTrace.size() > 0) {
            AckTrace trace;
            trace.msgId = ackMsgId;
            trace.originNode = originNode;
            trace.targetNode = _mesh.getNodeId();
            trace.receivedAt = millis();

            for (JsonVariant h : hopTrace) {
                HopInfo hi;
                hi.nodeId = h["n"] | 0;
                hi.localTs = h["lt"] | 0;
                hi.networkTs = h["nt"] | 0;
                trace.hops.push_back(hi);
            }

            if (_pendingMessages.find(ackMsgId) != _pendingMessages.end()) {
                trace.totalRttMs = millis() - _pendingMessages[ackMsgId].sentAt;
            }

            storeAckTrace(trace);
        }

        if (bcId > 0) {
            handleBroadcastAck(bcId, originNode, 0);
        }

        handleAck(from, ackMsgId, pathArr);
        return;
    }

    if (type == MsgType::Ping) {
        handlePing(from, msgId, pathArr);
        return;
    }

    if (type == MsgType::Pong) {
        uint32_t originalPingId = doc["pingMsgId"] | 0;
        handlePong(from, msgId, originalPingId, pathArr);
        return;
    }

    if (msgId > 0 && needsAck) {
        uint32_t bcId = doc["bcId"] | 0;
        if (isDuplicateMessage(msgId)) {
            sendAckFor(originNode, msgId, pathArr);
            return;
        }
        addProcessedMsgId(msgId);
        
        _outDoc.clear();
        _outDoc["type"] = "ack";
        _outDoc["role"] = roleLabel();
        _outDoc["deviceId"] = _deviceId;
        _outDoc["nodeId"] = _mesh.getNodeId();
        _outDoc["ts"] = millis();
        _outDoc["nts"] = getNetworkTime();
        _outDoc["ackMsgId"] = msgId;
        if (bcId > 0) {
            _outDoc["bcId"] = bcId;
        }

        JsonArray newPath = _outDoc.createNestedArray("path");
        newPath.add(_mesh.getNodeId());

        JsonArray hopTrace = _outDoc.createNestedArray("hopTrace");
        JsonObject hop = hopTrace.createNestedObject();
        hop["n"] = _mesh.getNodeId();
        hop["lt"] = millis();
        hop["nt"] = getNetworkTime();

        String payload;
        serializeJson(_outDoc, payload);
        sendRaw(originNode, payload);
    }

    if (_receiveCb) {
        _receiveCb(type, originNode, doc);
    }
}

void UPAMesh::handleRepeaterForward(uint32_t destNode, JsonDocument& doc) {
    appendToPath(doc);
    
    String payload;
    serializeJson(doc, payload);
    
    sendRaw(destNode, payload);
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
            pm.nextRetryAt = now + calculateTimeout(pm.targetNode, pm.retryCount);
        } else {
            pm.nextRetryAt = now + calculateTimeout(pm.targetNode, pm.retryCount);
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

    uint32_t now = millis();
    auto nodeList = _mesh.getNodeList();
    std::vector<QueuedMessage> remaining;

    for (auto& qm : _messageQueue) {
        if (now >= qm.expiresAt) {
            triggerDeliveryCallback(qm.msgId, qm.targetNode, DeliveryStatus::Failed, qm.callback);
            updateNodeStats(qm.targetNode, false, false, false, true);
            continue;
        }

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
            pm.expectedHops = _config.defaultExpectedHops;
            pm.nextRetryAt = pm.sentAt + calculateTimeout(qm.targetNode, 0);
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
            appendToPath(_outDoc);
            String payload;
            serializeJson(_outDoc, payload);

            if (sendRaw(nid, payload)) {
                ns.lastPingSent = now;
            }
        }
    }
}

void UPAMesh::sendAckFor(uint32_t to, uint32_t ackMsgId, const JsonArray& path) {
    _outDoc.clear();
    _outDoc["type"] = "ack";
    _outDoc["role"] = roleLabel();
    _outDoc["deviceId"] = _deviceId;
    _outDoc["nodeId"] = _mesh.getNodeId();
    _outDoc["ts"] = millis();
    _outDoc["nts"] = getNetworkTime();
    _outDoc["ackMsgId"] = ackMsgId;

    JsonArray newPath = _outDoc.createNestedArray("path");
    newPath.add(_mesh.getNodeId());

    JsonArray hopTrace = _outDoc.createNestedArray("hopTrace");
    JsonObject hop = hopTrace.createNestedObject();
    hop["n"] = _mesh.getNodeId();
    hop["lt"] = millis();
    hop["nt"] = getNetworkTime();

    String payload;
    serializeJson(_outDoc, payload);
    sendRaw(to, payload);
}

void UPAMesh::handleAck(uint32_t from, uint32_t ackMsgId, const JsonArray& path) {
    uint32_t bcId = 0;
    for (auto& kv : _broadcastTrackers) {
        if (kv.second.nodeStatus.find(from) != kv.second.nodeStatus.end()) {
            if (!kv.second.nodeStatus[from].delivered) {
                bcId = kv.first;
                break;
            }
        }
    }

    if (bcId > 0) {
        handleBroadcastAck(bcId, from, 0);
    }

    if (_pendingMessages.find(ackMsgId) == _pendingMessages.end()) {
        return;
    }

    PendingMessage& pm = _pendingMessages[ackMsgId];
    pm.acknowledged = true;

    uint32_t rtt = millis() - pm.sentAt;
    updateLatency(from, rtt);
    updateNodeStats(from, false, false, true, false);

    if (path.size() > 0) {
        uint8_t hopCount = path.size();
        updateNodeHopCount(from, hopCount);
    }

    triggerDeliveryCallback(pm.msgId, pm.targetNode, DeliveryStatus::Delivered, pm.callback);

    _pendingMessages.erase(ackMsgId);
}

void UPAMesh::handlePing(uint32_t from, uint32_t pingMsgId, const JsonArray& path) {
    _outDoc.clear();
    _outDoc["type"] = "pong";
    _outDoc["role"] = roleLabel();
    _outDoc["deviceId"] = _deviceId;
    _outDoc["nodeId"] = _mesh.getNodeId();
    _outDoc["ts"] = millis();
    _outDoc["pingMsgId"] = pingMsgId;

    JsonArray newPath = _outDoc.createNestedArray("path");
    newPath.add(_mesh.getNodeId());

    String payload;
    serializeJson(_outDoc, payload);
    sendRaw(from, payload);
}

void UPAMesh::handlePong(uint32_t from, uint32_t pongMsgId, uint32_t originalPingId, const JsonArray& path) {
    (void)pongMsgId;
    (void)originalPingId;

    ensureNodeStats(from);
    NodeStats& ns = _nodeStats[from];

    if (ns.lastPingSent > 0) {
        uint32_t rtt = millis() - ns.lastPingSent;
        updateLatency(from, rtt);
        ns.lastPongReceived = millis();
    }

    if (path.size() > 0) {
        updateNodeHopCount(from, path.size());
    }
}

uint32_t UPAMesh::generateMsgId() {
    uint32_t id = ((_mesh.getNodeId() & 0xFFFF) << 16) | (_nextMsgId++ & 0xFFFF);
    if ((_nextMsgId & 0xFFFF) == 0) {
        _nextMsgId = 1;
    }
    return id;
}

uint32_t UPAMesh::calculateTimeout(uint32_t targetNode, uint8_t retryCount) {
    if (!_config.adaptiveTimeout) {
        return calculateTimeoutForHops(_config.defaultExpectedHops, retryCount);
    }

    uint8_t hopCount = _config.defaultExpectedHops;
    if (_nodePathHistory.find(targetNode) != _nodePathHistory.end()) {
        hopCount = _nodePathHistory[targetNode].hopCount;
    }

    return calculateTimeoutForHops(hopCount, retryCount);
}

uint32_t UPAMesh::calculateTimeoutForHops(uint8_t hopCount, uint8_t retryCount) {
    if (hopCount == 0) {
        hopCount = 1;
    }

    uint32_t baseRtt = _config.baseTimeoutPerHopMs * hopCount * 2;

    if (!_config.exponentialBackoff) {
        return baseRtt;
    }

    float multiplier = 1.0f;
    for (uint8_t i = 0; i < retryCount; i++) {
        multiplier *= _config.backoffMultiplier;
    }

    uint32_t jitter = random(0, baseRtt / 4);
    uint32_t timeout = (uint32_t)(baseRtt * multiplier) + jitter;

    if (timeout > _config.maxBackoffMs) {
        timeout = _config.maxBackoffMs;
    }

    return timeout;
}

void UPAMesh::buildEnvelope(MsgType type, const JsonDocument& data, JsonDocument& out, uint32_t msgId, bool needsAck, uint32_t destNode) {
    out["type"] = typeLabel(type);
    out["role"] = roleLabel();
    out["deviceId"] = _deviceId;
    out["nodeId"] = _mesh.getNodeId();
    out["ts"] = millis();
    out["nts"] = getNetworkTime();

    if (destNode > 0) {
        out["dest"] = destNode;
    }

    if (msgId > 0) {
        out["msgId"] = msgId;
    }

    if (needsAck) {
        out["needsAck"] = true;
    }

    out["data"].set(data);
}

void UPAMesh::appendToPath(JsonDocument& doc) {
    JsonArray path = doc["path"];
    if (path.isNull()) {
        path = doc.createNestedArray("path");
    }

    if (path.size() < UPA_MAX_PATH_LENGTH) {
        path.add(_mesh.getNodeId());
    }

    doc["hopCount"] = path.size();
}

bool UPAMesh::sendRaw(uint32_t to, const String& payload) {
    return _mesh.sendSingle(to, payload);
}

bool UPAMesh::broadcastRaw(const String& payload) {
    return _mesh.sendBroadcast(payload);
}

void UPAMesh::extractPathInfo(const JsonDocument& doc, PathInfo& pathOut) {
    pathOut.nodes.clear();
    pathOut.hopCount = 0;
    pathOut.originNode = doc["nodeId"] | 0;
    pathOut.originMsgId = doc["msgId"] | 0;
    pathOut.receivedAt = millis();

    JsonArrayConst path = doc["path"];
    if (!path.isNull()) {
        for (JsonVariantConst v : path) {
            pathOut.nodes.push_back(v.as<uint32_t>());
        }
        pathOut.hopCount = pathOut.nodes.size();
    }
}

void UPAMesh::updatePathHistory(uint32_t originNode, const PathInfo& path) {
    _nodePathHistory[originNode] = path;
}

void UPAMesh::registerRepeaterFromPath(const JsonArray& path, const JsonDocument& doc) {
    if (path.isNull() || path.size() < 2) {
        return;
    }

    String senderRole = doc["role"] | "";
    uint32_t originNode = doc["nodeId"] | 0;

    for (size_t i = 0; i < path.size(); i++) {
        uint32_t nodeInPath = path[i].as<uint32_t>();

        if (nodeInPath == originNode) {
            continue;
        }

        if (nodeInPath == _mesh.getNodeId()) {
            continue;
        }

        ensureRepeaterInfo(nodeInPath);
        updateRepeaterStats(nodeInPath, i + 1);
    }
}

void UPAMesh::updateRepeaterStats(uint32_t repeaterId, uint8_t hopPosition) {
    ensureRepeaterInfo(repeaterId);
    RepeaterInfo& ri = _repeaterRegistry[repeaterId];

    ri.messagesRelayed++;
    ri.lastSeenInPath = millis();
    ri.timesInPath++;

    float oldAvg = ri.avgHopPosition;
    float count = (float)ri.timesInPath;
    ri.avgHopPosition = oldAvg + ((float)hopPosition - oldAvg) / count;

    recalculateRepeaterQuality(repeaterId);
}

void UPAMesh::ensureRepeaterInfo(uint32_t repeaterId) {
    if (_repeaterRegistry.find(repeaterId) == _repeaterRegistry.end()) {
        RepeaterInfo ri;
        ri.repeaterId = repeaterId;
        ri.deviceId = "";
        ri.messagesRelayed = 0;
        ri.lastSeenInPath = millis();
        ri.firstSeen = millis();
        ri.avgHopPosition = 0.0f;
        ri.timesInPath = 0;
        ri.quality = ConnectionQuality::Good;
        ri.isAlive = true;
        _repeaterRegistry[repeaterId] = ri;
    }
}

void UPAMesh::recalculateRepeaterQuality(uint32_t repeaterId) {
    if (_repeaterRegistry.find(repeaterId) == _repeaterRegistry.end()) {
        return;
    }

    RepeaterInfo& ri = _repeaterRegistry[repeaterId];
    uint32_t now = millis();

    if (now - ri.lastSeenInPath > _config.deadNodeThresholdMs) {
        ri.quality = ConnectionQuality::Dead;
        ri.isAlive = false;
        return;
    }

    ri.isAlive = true;

    uint32_t timeSinceLastSeen = now - ri.lastSeenInPath;
    if (timeSinceLastSeen < 10000 && ri.messagesRelayed > 10) {
        ri.quality = ConnectionQuality::Excellent;
    } else if (timeSinceLastSeen < 30000 && ri.messagesRelayed > 5) {
        ri.quality = ConnectionQuality::Good;
    } else if (timeSinceLastSeen < 60000) {
        ri.quality = ConnectionQuality::Fair;
    } else {
        ri.quality = ConnectionQuality::Poor;
    }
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

void UPAMesh::updateNodeHopCount(uint32_t nodeId, uint8_t hopCount) {
    ensureNodeStats(nodeId);
    NodeStats& ns = _nodeStats[nodeId];

    if (ns.avgHopCount == 0) {
        ns.avgHopCount = hopCount;
    } else {
        ns.avgHopCount = (uint8_t)(0.8f * ns.avgHopCount + 0.2f * hopCount);
    }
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
        ns.avgHopCount = 0;
        ns.quality = ConnectionQuality::Good;
        _nodeStats[nodeId] = ns;
    }
}

bool UPAMesh::isDuplicateMessage(uint32_t msgId) {
    return _processedMsgIdSet.find(msgId) != _processedMsgIdSet.end();
}

void UPAMesh::addProcessedMsgId(uint32_t msgId) {
    _processedMsgIds.push_back(msgId);
    _processedMsgIdSet.insert(msgId);
    while (_processedMsgIds.size() > UPA_MAX_PROCESSED_IDS) {
        _processedMsgIdSet.erase(_processedMsgIds.front());
        _processedMsgIds.pop_front();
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

Role UPAMesh::parseRole(const char* role) {
    if (!role || role[0] == '\0') {
        return Role::Node;
    }
    if (strcmp(role, "gateway") == 0) return Role::Gateway;
    if (strcmp(role, "repeater") == 0) return Role::Repeater;
    return Role::Node;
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

void UPAMesh::processBroadcasts() {
    if (_broadcastTrackers.empty()) {
        return;
    }

    uint32_t now = millis();
    std::vector<uint32_t> toFinalize;

    for (auto& kv : _broadcastTrackers) {
        BroadcastTracker& tracker = kv.second;

        bool allDelivered = true;
        for (auto& ns : tracker.nodeStatus) {
            if (!ns.second.delivered) {
                allDelivered = false;
                break;
            }
        }

        if (allDelivered) {
            toFinalize.push_back(kv.first);
            continue;
        }

        if (now < tracker.nextRetryAt) {
            continue;
        }

        if (tracker.retryRound >= _config.maxRetries) {
            toFinalize.push_back(kv.first);
            continue;
        }

        tracker.retryRound++;
        tracker.nextRetryAt = now + calculateTimeoutForHops(_config.defaultExpectedHops, tracker.retryRound);

        for (auto& ns : tracker.nodeStatus) {
            if (!ns.second.delivered) {
                ns.second.attempts++;
                sendRaw(ns.first, tracker.payload);
            }
        }
    }

    for (uint32_t id : toFinalize) {
        finalizeBroadcast(id);
    }
}

void UPAMesh::handleBroadcastAck(uint32_t broadcastId, uint32_t fromNode, uint32_t rttMs) {
    if (_broadcastTrackers.find(broadcastId) == _broadcastTrackers.end()) {
        return;
    }

    BroadcastTracker& tracker = _broadcastTrackers[broadcastId];

    if (tracker.nodeStatus.find(fromNode) == tracker.nodeStatus.end()) {
        return;
    }

    if (tracker.nodeStatus[fromNode].delivered) {
        return;
    }

    tracker.nodeStatus[fromNode].delivered = true;
    tracker.nodeStatus[fromNode].latencyMs = rttMs > 0 ? rttMs : (millis() - tracker.startedAt);
}

void UPAMesh::finalizeBroadcast(uint32_t broadcastId) {
    if (_broadcastTrackers.find(broadcastId) == _broadcastTrackers.end()) {
        return;
    }

    BroadcastTracker& tracker = _broadcastTrackers[broadcastId];

    BroadcastResult result;
    result.broadcastId = broadcastId;
    result.totalNodes = tracker.nodeStatus.size();
    result.deliveredCount = 0;
    result.failedCount = 0;
    result.startedAt = tracker.startedAt;
    result.completedAt = millis();

    for (auto& kv : tracker.nodeStatus) {
        result.nodeResults.push_back(kv.second);
        if (kv.second.delivered) {
            result.deliveredCount++;
        } else {
            result.failedCount++;
        }
    }

    if (result.deliveredCount == result.totalNodes) {
        result.status = BroadcastStatus::Completed;
    } else if (result.deliveredCount > 0) {
        result.status = BroadcastStatus::PartialSuccess;
    } else {
        result.status = BroadcastStatus::Failed;
    }

    if (tracker.callback) {
        tracker.callback(result);
    }

    _broadcastTrackers.erase(broadcastId);
}

void UPAMesh::storeAckTrace(const AckTrace& trace) {
    _lastAckTrace = trace;
    _ackTraceHistory.push_back(trace);

    while (_ackTraceHistory.size() > UPA_MAX_ACK_TRACES) {
        _ackTraceHistory.pop_front();
    }

    if (_ackTraceCb) {
        _ackTraceCb(trace);
    }
}
