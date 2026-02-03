#pragma once

#include <painlessMesh.h>
#include <list>
#include <deque>
#include <unordered_set>

#include "UPATypes.h"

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
