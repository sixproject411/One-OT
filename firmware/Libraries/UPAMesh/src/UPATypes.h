#pragma once

#include <Arduino.h>
#include <ArduinoJson.h>
#include <functional>
#include <vector>
#include <map>

#include "UPAConfig.h"

enum class Role : uint8_t { 
    Node, 
    Gateway, 
    Repeater 
};

enum class MsgType : uint8_t { 
    Status, 
    Control, 
    Hello, 
    Ack, 
    Event, 
    Ping,
    Pong,
    Unknown 
};

enum class DeliveryStatus : uint8_t {
    Pending,
    Sent,
    Delivered,
    Failed,
    Queued
};

enum class ConnectionQuality : uint8_t {
    Excellent,
    Good,
    Fair,
    Poor,
    Dead
};

enum class BroadcastStatus : uint8_t {
    InProgress,
    Completed,
    PartialSuccess,
    Failed,
    Cancelled
};

struct ReliabilityConfig {
    uint8_t maxRetries = 3;
    uint32_t baseTimeoutMs = 500;
    bool exponentialBackoff = true;
    float backoffMultiplier = 2.0f;
    uint32_t maxBackoffMs = 8000;
    uint16_t maxQueueSize = UPA_MAX_QUEUE;
    uint16_t maxPendingMessages = UPA_MAX_PENDING;
    uint32_t statsWindowMs = 60000;
    bool enableHeartbeat = true;
    uint32_t heartbeatIntervalMs = 30000;
    uint32_t deadNodeThresholdMs = 90000;
    uint32_t baseTimeoutPerHopMs = 150;
    uint8_t defaultExpectedHops = 2;
    bool adaptiveTimeout = true;
    uint16_t debugMsgTypes = 0;
    uint32_t queueMessageExpiryMs = 120000;
};

struct PathInfo {
    std::vector<uint32_t> nodes;
    uint8_t hopCount;
    uint32_t originNode;
    uint32_t originMsgId;
    uint32_t receivedAt;
};

struct RepeaterInfo {
    uint32_t repeaterId;
    String deviceId;
    uint32_t messagesRelayed;
    uint32_t lastSeenInPath;
    uint32_t firstSeen;
    float avgHopPosition;
    uint32_t timesInPath;
    ConnectionQuality quality;
    bool isAlive;
};

struct PendingMessage {
    uint32_t msgId;
    uint32_t targetNode;
    MsgType type;
    String payload;
    uint32_t sentAt;
    uint32_t nextRetryAt;
    uint8_t retryCount;
    uint8_t expectedHops;
    bool acknowledged;
    std::function<void(uint32_t, uint32_t, DeliveryStatus)> callback;
};

struct QueuedMessage {
    uint32_t msgId;
    uint32_t targetNode;
    MsgType type;
    String payload;
    uint32_t queuedAt;
    uint32_t expiresAt;
    std::function<void(uint32_t, uint32_t, DeliveryStatus)> callback;
};

struct NodeStats {
    uint32_t nodeId;
    uint32_t messagesSent;
    uint32_t messagesReceived;
    uint32_t messagesAcked;
    uint32_t messagesFailed;
    uint32_t lastSeen;
    uint32_t lastPingSent;
    uint32_t lastPongReceived;
    float avgLatencyMs;
    float packetLossRate;
    uint8_t avgHopCount;
    ConnectionQuality quality;
};

struct NetworkStats {
    uint32_t totalNodes;
    uint32_t activeNodes;
    uint32_t deadNodes;
    uint32_t totalRepeaters;
    uint32_t activeRepeaters;
    uint32_t totalMessagesSent;
    uint32_t totalMessagesDelivered;
    uint32_t totalMessagesFailed;
    uint32_t totalMessagesQueued;
    float overallDeliveryRate;
    float avgNetworkLatency;
    float avgHopCount;
};

struct HopInfo {
    uint32_t nodeId;
    uint32_t localTs;
    uint32_t networkTs;
};

struct AckTrace {
    uint32_t msgId;
    uint32_t originNode;
    uint32_t targetNode;
    uint32_t totalRttMs;
    std::vector<HopInfo> hops;
    uint32_t receivedAt;
};

struct BroadcastNodeResult {
    uint32_t nodeId;
    bool delivered;
    uint8_t attempts;
    uint32_t latencyMs;
};

struct BroadcastResult {
    uint32_t broadcastId;
    BroadcastStatus status;
    uint32_t totalNodes;
    uint32_t deliveredCount;
    uint32_t failedCount;
    std::vector<BroadcastNodeResult> nodeResults;
    uint32_t startedAt;
    uint32_t completedAt;
};

struct BroadcastTracker {
    uint32_t broadcastId;
    MsgType type;
    String payload;
    std::map<uint32_t, BroadcastNodeResult> nodeStatus;
    uint32_t startedAt;
    uint32_t nextRetryAt;
    uint8_t retryRound;
    std::function<void(const BroadcastResult&)> callback;
};

struct MemoryInfo {
    size_t libraryUsage;
    size_t freeHeap;
    size_t largestFreeBlock;
    float fragmentationRatio;
};

using DeliveryCallback = std::function<void(uint32_t msgId, uint32_t targetNode, DeliveryStatus status)>;
using ReceiveCallback = std::function<void(MsgType type, uint32_t from, const JsonDocument& doc)>;
using ConnectionCallback = std::function<void(uint32_t nodeId)>;
using ChangedCallback = std::function<void()>;
using PathCallback = std::function<void(uint32_t from, const PathInfo& path)>;
using TimeSyncCallback = std::function<void(int32_t offsetUs)>;
using AckTraceCallback = std::function<void(const AckTrace& trace)>;
using BroadcastResultCallback = std::function<void(const BroadcastResult& result)>;
