# UPAMesh

UPAMesh is a robust wrapper around painlessMesh that provides guaranteed message delivery, automatic retry mechanisms, path tracking, repeater monitoring, and standardized JSON payloads for ESP32/ESP8266 mesh networks.

## Features

- Role-based mesh setup: `Gateway`, `Node`, `Repeater`
- Guaranteed message delivery with ACK system
- Automatic retry with exponential backoff
- Adaptive timeout based on hop count
- Path tracking for message route visibility
- Repeater registry and health monitoring
- Message queue for offline nodes
- Per-node and network-wide statistics
- Connection quality monitoring
- Heartbeat-based health detection
- Duplicate message prevention
- Platform-aware memory management (ESP32/ESP8266)
- Flexible topology support: direct, parallel, serial, mixed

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

```json
{
  "type": "status|control|hello|ack|event|ping|pong",
  "role": "node|gateway|repeater",
  "deviceId": "device-1",
  "nodeId": 123456789,
  "ts": 123456,
  "msgId": 42,
  "needsAck": true,
  "hopCount": 3,
  "path": [111111111, 222222222, 333333333],
  "data": { "any": "payload" }
}
```

## Configuration

```cpp
struct ReliabilityConfig {
    uint8_t maxRetries = 3;
    uint32_t baseTimeoutMs = 500;
    bool exponentialBackoff = true;
    float backoffMultiplier = 2.0f;
    uint32_t maxBackoffMs = 8000;
    uint16_t maxQueueSize = 50;
    uint16_t maxPendingMessages = 32;
    uint32_t statsWindowMs = 60000;
    bool enableHeartbeat = true;
    uint32_t heartbeatIntervalMs = 30000;
    uint32_t deadNodeThresholdMs = 90000;
    uint32_t baseTimeoutPerHopMs = 150;
    uint8_t defaultExpectedHops = 2;
    bool adaptiveTimeout = true;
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
```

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
void onNodeConnected(const ConnectionCallback& cb);
void onNodeDisconnected(const ConnectionCallback& cb);
void onChangedConnections(const ChangedCallback& cb);
void onDelivery(const DeliveryCallback& cb);
void onPathReceived(const PathCallback& cb);
```

## Callback Types

```cpp
using DeliveryCallback = std::function<void(uint32_t msgId, uint32_t targetNode, DeliveryStatus status)>;
using ReceiveCallback = std::function<void(MsgType type, uint32_t from, const JsonDocument& doc)>;
using ConnectionCallback = std::function<void(uint32_t nodeId)>;
using ChangedCallback = std::function<void()>;
using PathCallback = std::function<void(uint32_t from, const PathInfo& path)>;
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

| Hops | Base RTT | Retry 0 | Retry 1 | Retry 2 |
|------|----------|---------|---------|---------|
| 1 | 300ms | 300ms | 600ms | 1200ms |
| 2 | 600ms | 600ms | 1200ms | 2400ms |
| 4 | 1200ms | 1200ms | 2400ms | 4800ms |

## Examples

- `examples/basic/basic.ino` - Simple mesh node
- `examples/gateway/gateway.ino` - Basic gateway
- `examples/node/node.ino` - Basic node
- `examples/repeater/repeater.ino` - Basic repeater
- `examples/reliable_node/reliable_node.ino` - Node with full reliability
- `examples/reliable_gateway/reliable_gateway.ino` - Gateway with path & repeater monitoring
- `examples/reliable_repeater/reliable_repeater.ino` - Repeater with path forwarding
- `examples/stress_test/stress_test.ino` - Reliability stress test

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
