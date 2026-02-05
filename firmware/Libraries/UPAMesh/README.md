# UPAMesh

UPAMesh is a wrapper around painlessMesh that adds role-based setup, a standardized JSON message envelope, and optional reliability features (ACK/retry/backoff/queue) for ESP32/ESP8266 mesh networks.

## Features

- Role-based mesh setup: `Gateway`, `Node`, `Repeater`
- Reliable unicast delivery with ACK system
- Automatic retry with exponential backoff
- Adaptive timeout based on hop count
- Optional queueing for offline/unreachable nodes
- Ack trace support (hop timestamps in ACK)
- Path/repeater monitoring (requires `path` data in received payloads)
- Per-node and network-wide statistics
- Connection quality monitoring
- Heartbeat-based health detection
- Duplicate message prevention
- Platform-aware memory management (ESP32/ESP8266)
- Flexible topology support: direct, parallel, serial, mixed

Notes:

- The README shows `path` / `hopCount` as optional fields. The current implementation does not append these fields to outgoing messages (see `appendToPath()` in `src/UPAMessaging.cpp`).
- Repeater registry updates depend on receiving a `path` array from other nodes; it is not populated automatically unless such data is present.

## Supported Topologies

```
Direct:     Gateway ──────────────────────► Node

Parallel:   Gateway ──┬── Repeater1 ──┬──► Node
                      ├── Repeater2 ──┤
                      └── Repeater3 ──┘

Serial:     Gateway ──► R1 ──► R2 ──► R3 ──► Node

Mixed:      Gateway ──┬── R1 ──► R2 ──┬──► Node
                      └───── R3 ──────┘
```

## Dependencies

- `Painless_Mesh`
- `ArduinoJson`
- `TaskScheduler`

## Payload Format

UPAMesh sends/receives a JSON envelope. The exact fields depend on message type.

```json
{
  "type": "status|control|hello|event|ping|pong|ack",
  "role": "node|gateway|repeater",
  "deviceId": "device-1",
  "nodeId": 123456789,
  "ts": 123456,
  "nts": 123456,
  "dest": 987654321,
  "msgId": 42,
  "needsAck": true,
  "bcId": 1001,
  "data": { "any": "payload" }
}
```

Fields:

- `ts`: local `millis()` timestamp on the sender.
- `nts`: mesh network time (derived from `painlessMesh::getNodeTime()`).
- `dest`: present for unicast (`send()` / `sendDirect()`), absent for broadcast.
- `needsAck`: present only for reliable sends (`send()` and `broadcastReliable()` payloads).
- `bcId`: present only for reliable broadcast tracking (`broadcastReliable()`).

ACK payload format (sent back when `needsAck=true`):

```json
{
  "type": "ack",
  "role": "node|gateway|repeater",
  "deviceId": "device-1",
  "nodeId": 123456789,
  "ts": 123456,
  "nts": 123456,
  "ackMsgId": 42,
  "bcId": 1001,
  "hopTrace": [
    { "n": 123456789, "lt": 123456, "nt": 123456 }
  ]
}
```

Optional/experimental fields (parsed if present in incoming messages):

- `path`: array of node IDs representing a route.
- `hopCount`: number of hops (typically `path.length`).

## Configuration

```cpp
struct ReliabilityConfig {
    uint8_t maxRetries = 3;
    uint32_t baseTimeoutMs = 500;
    bool exponentialBackoff = true;
    float backoffMultiplier = 2.0f;
    uint32_t maxBackoffMs = 8000;
    uint16_t maxQueueSize = 50;        // defaults may be platform-limited
    uint16_t maxPendingMessages = 32;  // defaults may be platform-limited
    uint32_t statsWindowMs = 60000;
    bool enableHeartbeat = true;
    uint32_t heartbeatIntervalMs = 30000;
    uint32_t deadNodeThresholdMs = 90000;
    uint32_t baseTimeoutPerHopMs = 150;
    uint8_t defaultExpectedHops = 2;
    bool adaptiveTimeout = true;
    uint16_t debugMsgTypes = 0;
    uint32_t queueMessageExpiryMs = 120000;
    uint32_t broadcastTimeoutMs = 60000;
};
```

## API Reference

### Constructor

```cpp
UPAMesh(Role role, const char* deviceId, const char* prefix, 
        const char* password, uint16_t port, uint8_t channel);
```

### Lifecycle

```cpp
void begin();
void loop();
void setConfig(const ReliabilityConfig& config);
```

### Reliable Messaging

```cpp
uint32_t send(uint32_t to, MsgType type, const JsonDocument& data, 
              DeliveryCallback onDelivery = nullptr);

uint32_t broadcast(MsgType type, const JsonDocument& data,
                   DeliveryCallback onDelivery = nullptr);

uint32_t broadcastReliable(MsgType type, const JsonDocument& data,
                           BroadcastResultCallback onResult = nullptr);
```

Notes:

- `send()` is reliable (ACK + retry). It may return a non-zero `msgId` even if the message is queued.
- `broadcast()` is best-effort (no ACK) and does not enqueue.
- `broadcastReliable()` tracks delivery per node by sending the same payload as individual unicasts with `needsAck=true` and a `bcId`.

### Direct Messaging (No ACK)

```cpp
bool sendDirect(uint32_t to, MsgType type, const JsonDocument& data);
bool broadcastDirect(MsgType type, const JsonDocument& data);
```

### Path Tracking

```cpp
PathInfo getLastMessagePath();
PathInfo getPathTo(uint32_t nodeId);
uint8_t getHopCountTo(uint32_t nodeId);
String pathToString(const PathInfo& path);
```

### Repeater Monitoring

```cpp
std::vector<RepeaterInfo> getAllRepeaters();
RepeaterInfo getRepeaterInfo(uint32_t repeaterId);
std::vector<uint32_t> getDeadRepeaters();
std::vector<uint32_t> getAliveRepeaters();
size_t getRepeaterCount();
bool isRepeater(uint32_t nodeId);
String repeatersToJson(bool pretty = false);
```

### Queue Management

```cpp
size_t getQueueSize(uint32_t nodeId = 0);
bool flushQueue(uint32_t nodeId = 0);
bool clearQueue(uint32_t nodeId = 0);
size_t getPendingCount();
```

### Statistics

```cpp
NodeStats getNodeStats(uint32_t nodeId);
NetworkStats getNetworkStats();
String statsToJson(bool pretty = false);
void resetStats();
```

### Health Monitoring

```cpp
ConnectionQuality getNodeQuality(uint32_t nodeId);
bool isNodeAlive(uint32_t nodeId);
std::vector<uint32_t> getDeadNodes();
std::vector<uint32_t> getAliveNodes();
```

### Callbacks

```cpp
void onReceive(const ReceiveCallback& cb);
void onNodeConnected(const MeshConnectionCallback& cb);
void onNodeDisconnected(const MeshConnectionCallback& cb);
void onChangedConnections(const ChangedCallback& cb);
void onDelivery(const DeliveryCallback& cb);
void onPathReceived(const PathCallback& cb);
void onTimeSync(const TimeSyncCallback& cb);
void onAckTrace(const AckTraceCallback& cb);
```

## Callback Types

```cpp
using DeliveryCallback = std::function<void(uint32_t msgId, uint32_t targetNode, DeliveryStatus status)>;
using ReceiveCallback = std::function<void(MsgType type, uint32_t from, const JsonDocument& doc)>;
using MeshConnectionCallback = std::function<void(uint32_t nodeId)>;
using ChangedCallback = std::function<void()>;
using PathCallback = std::function<void(uint32_t from, const PathInfo& path)>;
using TimeSyncCallback = std::function<void(int32_t offsetUs)>;
using AckTraceCallback = std::function<void(const AckTrace& trace)>;
using BroadcastResultCallback = std::function<void(const BroadcastResult& result)>;
```

## Data Structures

### PathInfo

```cpp
struct PathInfo {
    std::vector<uint32_t> nodes;
    uint8_t hopCount;
    uint32_t originNode;
    uint32_t originMsgId;
    uint32_t receivedAt;
};
```

### RepeaterInfo

```cpp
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
```

### NodeStats

```cpp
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
```

### NetworkStats

```cpp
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
```

## Adaptive Timeout

Timeout is calculated based on hop count:

```
timeout = baseTimeoutPerHopMs × hopCount × 2 × backoffMultiplier^retryCount
```

In code, a small random jitter is also added (up to ~25% of the base RTT), and the final timeout is clamped to `maxBackoffMs`.

| Hops | Base RTT | Retry 0 | Retry 1 | Retry 2 |
|------|----------|---------|---------|---------|
| 1 | 300ms | 300ms | 600ms | 1200ms |
| 2 | 600ms | 600ms | 1200ms | 2400ms |
| 4 | 1200ms | 1200ms | 2400ms | 4800ms |

## Examples

- `examples/gateway/gateway.ino` - Basic gateway
- `examples/node/node.ino` - Basic node
- `examples/repeater/repeater.ino` - Basic repeater

## Connection Quality Thresholds

| Quality | Packet Loss | Latency |
|---------|-------------|---------|
| Excellent | < 5% | < 100ms |
| Good | < 15% | < 300ms |
| Fair | < 30% | < 500ms |
| Poor | >= 30% | >= 500ms |
| Dead | Node not seen for deadNodeThresholdMs |

## Memory Limits (Platform-Aware)

| Platform | Max Pending | Max Queue | Max Nodes | Max Path | Max Repeaters |
|----------|-------------|-----------|-----------|----------|---------------|
| ESP32 | 32 | 50 | 20 | 10 | 15 |
| ESP8266 | 16 | 25 | 10 | 6 | 8 |

## License

MIT
