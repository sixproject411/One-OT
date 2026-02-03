#pragma once

#include <Arduino.h>
#include <painlessMesh.h>
#include <functional>
#include <list>
#include <map>
#include <vector>

#ifdef ESP32
static constexpr uint16_t UPA_MAX_PENDING = 32;
static constexpr uint16_t UPA_MAX_QUEUE = 50;
static constexpr uint16_t UPA_MAX_NODES = 20;
static constexpr uint16_t UPA_MAX_PROCESSED_IDS = 100;
#else
static constexpr uint16_t UPA_MAX_PENDING = 16;
static constexpr uint16_t UPA_MAX_QUEUE = 25;
static constexpr uint16_t UPA_MAX_NODES = 10;
static constexpr uint16_t UPA_MAX_PROCESSED_IDS = 50;
#endif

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

struct ReliabilityConfig {
    uint8_t maxRetries = 3;
    uint32_t baseTimeoutMs = 500;
    bool exponentialBackoff = true;
    float backoffMultiplier = 2.0f;
    uint32_t maxBackoffMs = 5000;
    uint16_t maxQueueSize = UPA_MAX_QUEUE;
    uint16_t maxPendingMessages = UPA_MAX_PENDING;
    uint32_t statsWindowMs = 60000;
    bool enableHeartbeat = true;
    uint32_t heartbeatIntervalMs = 30000;
    uint32_t deadNodeThresholdMs = 90000;
};

struct PendingMessage {
    uint32_t msgId;
    uint32_t targetNode;
    MsgType type;
    String payload;
    uint32_t sentAt;
    uint32_t nextRetryAt;
    uint8_t retryCount;
    bool acknowledged;
    std::function<void(uint32_t, uint32_t, DeliveryStatus)> callback;
};

struct QueuedMessage {
    uint32_t msgId;
    uint32_t targetNode;
    MsgType type;
    String payload;
    uint32_t queuedAt;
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
    ConnectionQuality quality;
};

struct NetworkStats {
    uint32_t totalNodes;
    uint32_t activeNodes;
    uint32_t deadNodes;
    uint32_t totalMessagesSent;
    uint32_t totalMessagesDelivered;
    uint32_t totalMessagesFailed;
    uint32_t totalMessagesQueued;
    float overallDeliveryRate;
    float avgNetworkLatency;
};

using DeliveryCallback = std::function<void(uint32_t msgId, uint32_t targetNode, DeliveryStatus status)>;
using ReceiveCallback = std::function<void(MsgType type, uint32_t from, const JsonDocument& doc)>;
using ConnectionCallback = std::function<void(uint32_t nodeId)>;
using ChangedCallback = std::function<void()>;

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

    bool setPeriodic(MsgType type, uint32_t intervalMs);
    bool setPeriodicData(MsgType type, const JsonDocument& data);
    bool enablePeriodic(MsgType type, bool enabled);

    uint32_t send(uint32_t to, MsgType type, const JsonDocument& data, DeliveryCallback onDelivery = nullptr);
    uint32_t broadcast(MsgType type, const JsonDocument& data, DeliveryCallback onDelivery = nullptr);
    bool sendDirect(uint32_t to, MsgType type, const JsonDocument& data);
    bool broadcastDirect(MsgType type, const JsonDocument& data);

    size_t getQueueSize(uint32_t nodeId = 0);
    bool flushQueue(uint32_t nodeId = 0);
    bool clearQueue(uint32_t nodeId = 0);
    size_t getPendingCount();

    NodeStats getNodeStats(uint32_t nodeId);
    NetworkStats getNetworkStats();
    String statsToJson(bool pretty = false);
    void resetStats();

    ConnectionQuality getNodeQuality(uint32_t nodeId);
    bool isNodeAlive(uint32_t nodeId);
    std::vector<uint32_t> getDeadNodes();
    std::vector<uint32_t> getAliveNodes();

    uint32_t nodeId();
    const char* deviceId() const;
    Role role() const;
    std::list<uint32_t> getNodeList(bool includeSelf = false);
    bool isConnected(uint32_t targetId);
    size_t nodeCount();
    String topologyJson(bool pretty = false);

private:
    static constexpr size_t kDataCapacity = 1024;
    static constexpr size_t kEnvelopeExtra = 256;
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
    std::vector<uint32_t> _processedMsgIds;
    uint32_t _lastHeartbeatMs;

    ReceiveCallback _receiveCb;
    ConnectionCallback _connectedCb;
    ConnectionCallback _disconnectedCb;
    ChangedCallback _changedCb;
    DeliveryCallback _globalDeliveryCb;

    void initMesh();
    void handleReceive(uint32_t from, String& msg);
    void processRetries();
    void processQueue();
    void processHeartbeat();
    void sendAckFor(uint32_t to, uint32_t ackMsgId);
    void handleAck(uint32_t from, uint32_t ackMsgId);
    void handlePing(uint32_t from, uint32_t pingMsgId);
    void handlePong(uint32_t from, uint32_t pongMsgId, uint32_t originalPingId);

    uint32_t generateMsgId();
    uint32_t calculateTimeout(uint8_t retryCount);
    void buildEnvelope(MsgType type, const JsonDocument& data, JsonDocument& out, uint32_t msgId = 0, bool needsAck = false);
    bool sendRaw(uint32_t to, const String& payload);
    bool broadcastRaw(const String& payload);

    void updateNodeStats(uint32_t nodeId, bool sent, bool received, bool acked, bool failed);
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
    static int8_t typeIndex(MsgType type);
    static MsgType indexType(size_t index);
};
