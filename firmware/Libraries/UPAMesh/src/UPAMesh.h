#pragma once

#include <Arduino.h>
#include <painlessMesh.h>
#include <functional>
#include <list>
#include <map>
#include <vector>
#include <deque>
#include <unordered_set>

#ifdef ESP32
static constexpr uint16_t UPA_MAX_PENDING = 32;
static constexpr uint16_t UPA_MAX_QUEUE = 50;
static constexpr uint16_t UPA_MAX_NODES = 20;
static constexpr uint16_t UPA_MAX_PROCESSED_IDS = 100;
static constexpr uint8_t UPA_MAX_PATH_LENGTH = 10;
static constexpr uint16_t UPA_MAX_REPEATERS = 15;
static constexpr uint16_t UPA_MAX_ACK_TRACES = 20;
static constexpr uint16_t UPA_MAX_BROADCASTS = 10;
#else
static constexpr uint16_t UPA_MAX_PENDING = 16;
static constexpr uint16_t UPA_MAX_QUEUE = 25;
static constexpr uint16_t UPA_MAX_NODES = 10;
static constexpr uint16_t UPA_MAX_PROCESSED_IDS = 50;
static constexpr uint8_t UPA_MAX_PATH_LENGTH = 6;
static constexpr uint16_t UPA_MAX_REPEATERS = 8;
static constexpr uint16_t UPA_MAX_ACK_TRACES = 10;
static constexpr uint16_t UPA_MAX_BROADCASTS = 5;
#endif

static constexpr uint32_t UPA_TIME_SYNC_THRESHOLD_US = 5000000;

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

using DeliveryCallback = std::function<void(uint32_t msgId, uint32_t targetNode, DeliveryStatus status)>;
using ReceiveCallback = std::function<void(MsgType type, uint32_t from, const JsonDocument& doc)>;
using ConnectionCallback = std::function<void(uint32_t nodeId)>;
using ChangedCallback = std::function<void()>;
using PathCallback = std::function<void(uint32_t from, const PathInfo& path)>;
using TimeSyncCallback = std::function<void(int32_t offsetUs)>;
using AckTraceCallback = std::function<void(const AckTrace& trace)>;
using BroadcastResultCallback = std::function<void(const BroadcastResult& result)>;

struct MemoryInfo {
    size_t libraryUsage;
    size_t freeHeap;
    size_t largestFreeBlock;
    float fragmentationRatio;
};

class UPAMesh {
public:
    UPAMesh(Role role, const char* deviceId, const char* prefix, const char* password, uint16_t port, uint8_t channel);

    void begin();
    void loop();

    void setConfig(const ReliabilityConfig& config);
    ReliabilityConfig getConfig() const;

    void onReceive(const ReceiveCallback& cb);
    void onNodeConnected(const ConnectionCallback& cb);
    void onNodeDisconnected(const ConnectionCallback& cb);
    void onChangedConnections(const ChangedCallback& cb);
    void onDelivery(const DeliveryCallback& cb);
    void onPathReceived(const PathCallback& cb);
    void onTimeSync(const TimeSyncCallback& cb);
    void onAckTrace(const AckTraceCallback& cb);

    bool setPeriodic(MsgType type, uint32_t intervalMs);
    bool setPeriodicData(MsgType type, const JsonDocument& data);
    bool enablePeriodic(MsgType type, bool enabled);

    uint32_t send(uint32_t to, MsgType type, const JsonDocument& data, DeliveryCallback onDelivery = nullptr);
    uint32_t broadcast(MsgType type, const JsonDocument& data, DeliveryCallback onDelivery = nullptr);
    uint32_t broadcastReliable(MsgType type, const JsonDocument& data, BroadcastResultCallback onResult = nullptr);
    bool sendDirect(uint32_t to, MsgType type, const JsonDocument& data);
    bool broadcastDirect(MsgType type, const JsonDocument& data);

    size_t getQueueSize(uint32_t nodeId = 0);
    bool flushQueue(uint32_t nodeId = 0);
    bool clearQueue(uint32_t nodeId = 0);
    size_t getPendingCount();

    uint32_t getNetworkTime();
    int32_t getTimeOffset();
    bool isTimeSynced();

    AckTrace getLastAckTrace();
    AckTrace getAckTrace(uint32_t msgId);

    BroadcastResult getBroadcastStatus(uint32_t broadcastId);
    bool cancelBroadcast(uint32_t broadcastId);

    NodeStats getNodeStats(uint32_t nodeId);
    NetworkStats getNetworkStats();
    String statsToJson(bool pretty = false);
    void resetStats();

    ConnectionQuality getNodeQuality(uint32_t nodeId);
    bool isNodeAlive(uint32_t nodeId);
    std::vector<uint32_t> getDeadNodes();
    std::vector<uint32_t> getAliveNodes();

    PathInfo getLastMessagePath();
    PathInfo getPathTo(uint32_t nodeId);
    uint8_t getHopCountTo(uint32_t nodeId);
    String pathToString(const PathInfo& path);

    std::vector<RepeaterInfo> getAllRepeaters();
    RepeaterInfo getRepeaterInfo(uint32_t repeaterId);
    std::vector<uint32_t> getDeadRepeaters();
    std::vector<uint32_t> getAliveRepeaters();
    size_t getRepeaterCount();
    bool isRepeater(uint32_t nodeId);
    String repeatersToJson(bool pretty = false);

    uint32_t nodeId();
    const char* deviceId() const;
    Role role() const;
    std::list<uint32_t> getNodeList(bool includeSelf = false);
    bool isConnected(uint32_t targetId);
    size_t nodeCount();
    String topologyJson(bool pretty = false);

    MemoryInfo getMemoryInfo() const;
    size_t getMemoryUsage() const;
    size_t getPendingMessagesMemory() const;
    size_t getQueueMemory() const;
    size_t getStatsMemory() const;

private:
    static constexpr size_t kDataCapacity = 1536;
    static constexpr size_t kEnvelopeExtra = 512;
    static constexpr size_t kMsgTypeCount = 7;

    Role _role;
    const char* _deviceId;
    const char* _prefix;
    const char* _password;
    uint16_t _port;
    uint8_t _channel;

    ReliabilityConfig _config;
    Scheduler _scheduler;
    painlessMesh _mesh;

    DynamicJsonDocument _periodicData[kMsgTypeCount];
    uint32_t _periodicInterval[kMsgTypeCount];
    uint32_t _periodicLastMs[kMsgTypeCount];
    bool _periodicEnabled[kMsgTypeCount];
    bool _periodicHasData[kMsgTypeCount];
    DynamicJsonDocument _outDoc;

    uint32_t _nextMsgId;
    std::map<uint32_t, PendingMessage> _pendingMessages;
    std::vector<QueuedMessage> _messageQueue;
    std::map<uint32_t, NodeStats> _nodeStats;
    std::deque<uint32_t> _processedMsgIds;
    std::unordered_set<uint32_t> _processedMsgIdSet;
    uint32_t _lastHeartbeatMs;

    PathInfo _lastPath;
    std::map<uint32_t, PathInfo> _nodePathHistory;
    std::map<uint32_t, RepeaterInfo> _repeaterRegistry;

    TimeSyncCallback _timeSyncCb;
    AckTraceCallback _ackTraceCb;
    int32_t _lastTimeOffset;
    bool _timeSynced;
    AckTrace _lastAckTrace;
    std::deque<AckTrace> _ackTraceHistory;
    std::map<uint32_t, BroadcastTracker> _broadcastTrackers;

    ReceiveCallback _receiveCb;
    ConnectionCallback _connectedCb;
    ConnectionCallback _disconnectedCb;
    ChangedCallback _changedCb;
    DeliveryCallback _globalDeliveryCb;
    PathCallback _pathCb;

    void initMesh();
    void handleReceive(uint32_t from, String& msg);
    void handleRepeaterForward(uint32_t destNode, JsonDocument& doc);
    void processRetries();
    void processQueue();
    void processHeartbeat();
    void sendAckFor(uint32_t to, uint32_t ackMsgId, const JsonArray& path);
    void handleAck(uint32_t from, uint32_t ackMsgId, const JsonArray& path);
    void handlePing(uint32_t from, uint32_t pingMsgId, const JsonArray& path);
    void handlePong(uint32_t from, uint32_t pongMsgId, uint32_t originalPingId, const JsonArray& path);

    void processBroadcasts();
    void handleBroadcastAck(uint32_t broadcastId, uint32_t fromNode, uint32_t rttMs);
    void finalizeBroadcast(uint32_t broadcastId);
    void storeAckTrace(const AckTrace& trace);

    uint32_t generateMsgId();
    uint32_t calculateTimeout(uint32_t targetNode, uint8_t retryCount);
    uint32_t calculateTimeoutForHops(uint8_t hopCount, uint8_t retryCount);
    void buildEnvelope(MsgType type, const JsonDocument& data, JsonDocument& out, uint32_t msgId = 0, bool needsAck = false, uint32_t destNode = 0);
    void appendToPath(JsonDocument& doc);
    bool sendRaw(uint32_t to, const String& payload);
    bool broadcastRaw(const String& payload);

    void extractPathInfo(const JsonDocument& doc, PathInfo& pathOut);
    void updatePathHistory(uint32_t originNode, const PathInfo& path);
    void registerRepeaterFromPath(const JsonArray& path, const JsonDocument& doc);
    void updateRepeaterStats(uint32_t repeaterId, uint8_t hopPosition);
    void ensureRepeaterInfo(uint32_t repeaterId);
    void recalculateRepeaterQuality(uint32_t repeaterId);

    void updateNodeStats(uint32_t nodeId, bool sent, bool received, bool acked, bool failed);
    void updateNodeHopCount(uint32_t nodeId, uint8_t hopCount);
    void updateLatency(uint32_t nodeId, uint32_t rttMs);
    void recalculateNodeQuality(uint32_t nodeId);
    void markNodeSeen(uint32_t nodeId);
    void ensureNodeStats(uint32_t nodeId);
    bool isDuplicateMessage(uint32_t msgId);
    void addProcessedMsgId(uint32_t msgId);

    void triggerDeliveryCallback(uint32_t msgId, uint32_t targetNode, DeliveryStatus status, DeliveryCallback specificCb);

    const char* roleLabel() const;
    static const char* typeLabel(MsgType type);
    static MsgType parseType(const char* type);
    static Role parseRole(const char* role);
    static int8_t typeIndex(MsgType type);
    static MsgType indexType(size_t index);
};
