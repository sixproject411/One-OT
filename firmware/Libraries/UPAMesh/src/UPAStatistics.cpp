#include "UPAMesh.h"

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
