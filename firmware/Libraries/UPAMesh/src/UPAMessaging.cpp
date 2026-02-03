#include "UPAMesh.h"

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

  uint8_t expectedHops = getHopCountTo(to);
  if (expectedHops == 0) {
    expectedHops = _config.defaultExpectedHops;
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
  tracker.nextRetryAt = 0;
  tracker.retryRound = 0;
  tracker.callback = onResult;

  for (uint32_t nid : nodeList) {
    BroadcastNodeResult nr;
    nr.nodeId = nid;
    nr.delivered = false;
    nr.attempts = 0;
    nr.latencyMs = 0;
    tracker.nodeStatus[nid] = nr;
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
  bool flushed = false;
  uint32_t now = millis();

  auto it = _messageQueue.begin();
  while (it != _messageQueue.end()) {
    if (now >= it->expiresAt) {
      triggerDeliveryCallback(it->msgId, it->targetNode, DeliveryStatus::Failed, it->callback);
      it = _messageQueue.erase(it);
      continue;
    }

    if (nodeId == 0 || it->targetNode == nodeId) {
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
          flushed = true;
          it = _messageQueue.erase(it);
        } else {
          ++it;
        }
      } else {
        ++it;
      }
    } else {
      ++it;
    }
  }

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

  auto it = _messageQueue.begin();
  while (it != _messageQueue.end()) {
    if (it->targetNode == nodeId) {
      triggerDeliveryCallback(it->msgId, it->targetNode, DeliveryStatus::Failed, it->callback);
      it = _messageQueue.erase(it);
    } else {
      ++it;
    }
  }
  return true;
}

size_t UPAMesh::getPendingCount() {
  return _pendingMessages.size();
}

void UPAMesh::handleReceive(uint32_t from, String& msg) {
  JsonDocument doc;
  DeserializationError err = deserializeJson(doc, msg);
  if (err) {
    return;
  }

  markNodeSeen(from);
  updateNodeStats(from, false, true, false, false);

  MsgType type = parseType(doc["type"] | "");
  uint32_t msgId = doc["msgId"] | 0;
  bool needsAck = doc["needsAck"] | false;
  uint32_t originNode = doc["nodeId"] | from;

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
    uint32_t bcId = doc["bcId"] | 0;
    if (isDuplicateMessage(originNode, msgId)) {
      sendAckFor(originNode, msgId, bcId);
      return;
    }
    addProcessedMsgId(originNode, msgId);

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

    JsonArray hopTrace = _outDoc["hopTrace"].to<JsonArray>();
    JsonObject hop = hopTrace.add<JsonObject>();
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
  doc.remove("path");
  doc.remove("hopCount");
}

bool UPAMesh::sendRaw(uint32_t to, const String& payload) {
  return _mesh.sendSingle(to, payload);
}

bool UPAMesh::broadcastRaw(const String& payload) {
  return _mesh.sendBroadcast(payload);
}
