# UPAMesh

UPAMesh is a robust wrapper around painlessMesh that provides guaranteed message delivery, automatic retry mechanisms, health monitoring, and standardized JSON payloads for ESP32/ESP8266 mesh networks.

## Features

- Role-based mesh setup: `Gateway`, `Node`, `Repeater`
- Guaranteed message delivery with ACK system
- Automatic retry with exponential backoff
- Message queue for offline nodes
- Per-node and network-wide statistics
- Connection quality monitoring
- Heartbeat-based health detection
- Duplicate message prevention
- Platform-aware memory management (ESP32/ESP8266)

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
  "data": { "any": "payload" }
}
```

## Enums

```cpp
enum class Role : uint8_t { Node, Gateway, Repeater };

enum class MsgType : uint8_t { Status, Control, Hello, Ack, Event, Ping, Pong, Unknown };

enum class DeliveryStatus : uint8_t { Pending, Sent, Delivered, Failed, Queued };

enum class ConnectionQuality : uint8_t { Excellent, Good, Fair, Poor, Dead };
```

## Configuration

```cpp
struct ReliabilityConfig {
    uint8_t maxRetries = 3;
    uint32_t baseTimeoutMs = 500;
    bool exponentialBackoff = true;
    float backoffMultiplier = 2.0f;
    uint32_t maxBackoffMs = 5000;
    uint16_t maxQueueSize = 50;
    uint16_t maxPendingMessages = 32;
    uint32_t statsWindowMs = 60000;
    bool enableHeartbeat = true;
    uint32_t heartbeatIntervalMs = 30000;
    uint32_t deadNodeThresholdMs = 90000;
};

ReliabilityConfig config;
config.maxRetries = 3;
config.baseTimeoutMs = 500;
mesh.setConfig(config);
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

### Periodic Broadcasting

```cpp
bool setPeriodic(MsgType type, uint32_t intervalMs);
bool setPeriodicData(MsgType type, const JsonDocument& data);
bool enablePeriodic(MsgType type, bool enabled);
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
```

## Callback Types

```cpp
using DeliveryCallback = std::function<void(uint32_t msgId, uint32_t targetNode, DeliveryStatus status)>;
using ReceiveCallback = std::function<void(MsgType type, uint32_t from, const JsonDocument& doc)>;
using ConnectionCallback = std::function<void(uint32_t nodeId)>;
using ChangedCallback = std::function<void()>;
```

## Statistics Structures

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
```

## Reliable Node Example

```cpp
#include <UPAMesh.h>

UPAMesh mesh(Role::Node, "node-1", "UPA-MESH", "upa12345", 5555, 6);
DynamicJsonDocument data(256);

void onDelivery(uint32_t msgId, uint32_t target, DeliveryStatus status) {
    if (status == DeliveryStatus::Delivered) {
        Serial.printf("Message %u delivered to %u\n", msgId, target);
    } else if (status == DeliveryStatus::Failed) {
        Serial.printf("Message %u failed to %u\n", msgId, target);
    }
}

void setup() {
    Serial.begin(115200);
    
    ReliabilityConfig config;
    config.maxRetries = 3;
    config.baseTimeoutMs = 500;
    mesh.setConfig(config);
    
    mesh.onDelivery(onDelivery);
    mesh.begin();
}

void loop() {
    mesh.loop();
    
    static uint32_t lastSend = 0;
    if (millis() - lastSend > 5000) {
        lastSend = millis();
        data.clear();
        data["temp"] = random(20, 35);
        mesh.broadcast(MsgType::Status, data);
    }
}
```

## Examples

- `examples/basic/basic.ino` - Simple mesh node
- `examples/gateway/gateway.ino` - Gateway with control commands
- `examples/node/node.ino` - Node with status reporting
- `examples/repeater/repeater.ino` - Relay node
- `examples/reliable_node/reliable_node.ino` - Node with full reliability
- `examples/reliable_gateway/reliable_gateway.ino` - Gateway with monitoring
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

| Platform | Max Pending | Max Queue | Max Nodes | Processed IDs |
|----------|-------------|-----------|-----------|---------------|
| ESP32 | 32 | 50 | 20 | 100 |
| ESP8266 | 16 | 25 | 10 | 50 |

## License

MIT
