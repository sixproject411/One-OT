#include "UPAMesh.h"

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
