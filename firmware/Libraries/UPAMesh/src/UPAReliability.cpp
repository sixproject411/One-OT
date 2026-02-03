#include "UPAMesh.h"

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
        qm.expiresAt = now + _config.queueMessageExpiryMs;
        qm.callback = pm.callback;
        _messageQueue.push_back(qm);
      }

      toRemove.push_back(kv.first);
      continue;
    }

    pm.retryCount++;
    sendRaw(pm.targetNode, pm.payload);
    pm.nextRetryAt = now + calculateTimeout(pm.targetNode, pm.retryCount);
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
  uint8_t processed = 0;
  const uint8_t maxPerLoop = 5;

  auto it = _messageQueue.begin();
  while (it != _messageQueue.end() && processed < maxPerLoop) {
    if (now >= it->expiresAt) {
      triggerDeliveryCallback(it->msgId, it->targetNode, DeliveryStatus::Failed, it->callback);
      updateNodeStats(it->targetNode, false, false, false, true);
      it = _messageQueue.erase(it);
      continue;
    }

    if (_mesh.isConnected(it->targetNode)) {
        if (_pendingMessages.size() < _config.maxPendingMessages) {
            PendingMessage pm;
            pm.msgId = it->msgId;
            pm.targetNode = it->targetNode;
            pm.type = it->type;
            pm.payload = it->payload;
            pm.sentAt = millis();
            pm.expectedHops = getHopCountTo(it->targetNode);
            if (pm.expectedHops == 0) pm.expectedHops = _config.defaultExpectedHops;
            
            pm.nextRetryAt = pm.sentAt + calculateTimeout(it->targetNode, 0);
            pm.retryCount = 0;
            pm.acknowledged = false;
            pm.callback = it->callback;

            bool sent = sendRaw(it->targetNode, it->payload);
            if (sent) {
                _pendingMessages[it->msgId] = pm;
                updateNodeStats(it->targetNode, true, false, false, false);
                triggerDeliveryCallback(it->msgId, it->targetNode, DeliveryStatus::Sent, it->callback);
                it = _messageQueue.erase(it);
                processed++;
            } else {
                ++it;
            }
        } else {
            break; 
        }
    } else {
        ++it;
    }
  }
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
      JsonDocument pingData;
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

void UPAMesh::sendAckFor(uint32_t to, uint32_t ackMsgId, uint32_t bcId) {
  _outDoc.clear();
  _outDoc["type"] = "ack";
  _outDoc["role"] = roleLabel();
  _outDoc["deviceId"] = _deviceId;
  _outDoc["nodeId"] = _mesh.getNodeId();
  _outDoc["ts"] = millis();
  _outDoc["nts"] = getNetworkTime();
  _outDoc["ackMsgId"] = ackMsgId;
  if (bcId > 0) {
    _outDoc["bcId"] = bcId;
  }

  JsonArray hopTrace = _outDoc["hopTrace"].to<JsonArray>();
  JsonObject hop = hopTrace.add<JsonObject>();
  hop["n"] = _mesh.getNodeId();
  hop["lt"] = millis();
  hop["nt"] = getNetworkTime();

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
  (void)originalPingId;

  ensureNodeStats(from);
  NodeStats& ns = _nodeStats[from];

  if (ns.lastPingSent > 0) {
    uint32_t rtt = millis() - ns.lastPingSent;
    updateLatency(from, rtt);
    ns.lastPongReceived = millis();
  }
}

void UPAMesh::processBroadcasts() {
  if (_broadcastTrackers.empty()) {
    return;
  }

  uint32_t now = millis();
  std::vector<uint32_t> toFinalize;
  uint8_t sendsThisLoop = 0;
  const uint8_t maxSendsPerLoop = 3;

  for (auto& kv : _broadcastTrackers) {
    BroadcastTracker& tracker = kv.second;

    if (now - tracker.startedAt > _config.broadcastTimeoutMs) {
      toFinalize.push_back(kv.first);
      continue;
    }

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

    for (auto& ns : tracker.nodeStatus) {
      if (!ns.second.delivered && sendsThisLoop < maxSendsPerLoop) {
        if (ns.second.attempts == 0 || (tracker.retryRound > 0)) {
           ns.second.attempts++;
           sendRaw(ns.first, tracker.payload);
           sendsThisLoop++;
        }
      }
    }
    
    if (sendsThisLoop > 0) {
        tracker.retryRound++;
        tracker.nextRetryAt = now + calculateTimeoutForHops(_config.defaultExpectedHops, tracker.retryRound);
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

uint32_t UPAMesh::generateMsgId() {
  uint32_t id = _nextMsgId++;
  if (_nextMsgId == 0) {
    _nextMsgId = 1;
  }
  return id;
}

uint32_t UPAMesh::calculateTimeout(uint32_t targetNode, uint8_t retryCount) {
  uint8_t hops = getHopCountTo(targetNode);
  if (hops == 0) {
    hops = _config.defaultExpectedHops;
  }
  return calculateTimeoutForHops(hops, retryCount);
}

uint32_t UPAMesh::calculateTimeoutForHops(uint8_t hopCount, uint8_t retryCount) {
  if (hopCount == 0) {
    hopCount = 1;
  }

  uint32_t baseRtt = _config.baseTimeoutPerHopMs * hopCount * 2;
  if (baseRtt < _config.baseTimeoutMs) {
    baseRtt = _config.baseTimeoutMs;
  }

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

bool UPAMesh::isDuplicateMessage(uint32_t originNode, uint32_t msgId) {
  uint64_t key = (static_cast<uint64_t>(originNode) << 32) | msgId;
  return _processedMsgIdSet.find(key) != _processedMsgIdSet.end();
}

void UPAMesh::addProcessedMsgId(uint32_t originNode, uint32_t msgId) {
  uint64_t key = (static_cast<uint64_t>(originNode) << 32) | msgId;
  _processedMsgIds.push_back(key);
  _processedMsgIdSet.insert(key);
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

uint32_t UPAMesh::getNetworkTime() {
  return (uint32_t)(_mesh.getNodeTime() / 1000);
}

int32_t UPAMesh::getTimeOffset() {
  return _lastTimeOffset;
}

bool UPAMesh::isTimeSynced() {
  return _timeSynced;
}
