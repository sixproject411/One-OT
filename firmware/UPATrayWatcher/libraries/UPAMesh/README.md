# UPAMesh

UPAMesh is a minimal role-based wrapper for `painlessMesh`. It only handles mesh setup, bridge discovery, and raw `String` transport.

## Scope

- No JSON dependency in the API
- No ACK, retry, queue, stats, or protocol layer
- No device identity requirement
- No Firebase coupling
- Raw `String` in and raw `String` out

## Roles

- `UPA_MESH_BRIDGE`
- `UPA_MESH_NODE`
- `UPA_MESH_REPEATER`

## Behavior

### Bridge

- Starts mesh in `WIFI_AP_STA`
- Can connect to external WiFi with `setStationConfig()`
- Calls `setRoot(true)` and `setContainsRoot(true)`
- Broadcasts an announce message periodically

### Node

- Starts mesh in `WIFI_AP_STA`
- Calls `setContainsRoot(true)`
- Learns the current bridge from the announce message
- `sendToBridge()` sends unicast to the known bridge, or falls back to broadcast

### Repeater

- Starts mesh in `WIFI_AP_STA`
- Calls `setContainsRoot(true)`
- Forwards mesh traffic without adding protocol behavior

## Project Isolation

Different projects can run in the same location without joining the same mesh tree as long as they use different mesh credentials.

```cpp
meshA.begin(UPA_MESH_BRIDGE, "UPAMesh-A", "passA", 5555, 1);
meshB.begin(UPA_MESH_BRIDGE, "UPAMesh-B", "passB", 5555, 1);
```

Recommended isolation order:

1. Different `prefix`
2. Different `password`
3. Different `port` if needed
4. Different `channel` only if you need RF separation

## Public API

```cpp
enum UPAMeshRole {
  UPA_MESH_BRIDGE,
  UPA_MESH_NODE,
  UPA_MESH_REPEATER,
};

typedef void (*UPAMeshReceiveCallback)(uint32_t from, const String& msg);
typedef void (*UPAMeshConnectionCallback)(uint32_t nodeId);
typedef void (*UPAMeshChangedConnectionsCallback)();
typedef void (*UPAMeshDelayCallback)(uint32_t nodeId, int32_t delayUs);
typedef void (*UPAMeshTimeAdjustedCallback)(int32_t offset);

class UPAMesh {
public:
  UPAMesh();

  void setStationConfig(const char* ssid, const char* password);
  void setAnnounceInterval(unsigned long intervalMs);
  void setAnnounceMessage(const String& msg);
  void setDebugMsgTypes(uint16_t types);
  void setHostname(const char* hostname);

  void begin(UPAMeshRole role, const char* prefix, const char* password,
             uint16_t port = 5555, uint8_t channel = 1);
  void loop();

  bool sendToBridge(const String& msg);
  bool sendBroadcast(const String& msg);
  bool sendSingle(uint32_t target, const String& msg);

  void onReceive(UPAMeshReceiveCallback callback);
  void onNewConnection(UPAMeshConnectionCallback callback);
  void onDroppedConnection(UPAMeshConnectionCallback callback);
  void onChangedConnections(UPAMeshChangedConnectionsCallback callback);
  void onNodeDelayReceived(UPAMeshDelayCallback callback);
  void onNodeTimeAdjusted(UPAMeshTimeAdjustedCallback callback);

  UPAMeshRole getRole() const;
  bool isBridgeConnected();
  uint32_t getBridgeNodeId() const;
  uint32_t getNodeId();
  std::list<uint32_t> getNodeList(bool includeSelf = false);
  bool isConnected(uint32_t nodeId);
  uint32_t getNodeTime();
  bool startDelayMeas(uint32_t nodeId);

  painlessMesh& getMesh();
};
```

## Announce Message

Default announce message:

```text
__bridge__
```

You can change it with `setAnnounceMessage()`.

> **Warning:** The announce message is detected by exact string match. If you change the announce message to a string that another node might send as a regular message, that message will be **silently consumed** as an announce and never reach your `onReceive` callback. Choose a distinctive string that is unlikely to appear in real data.

## Usage

### Bridge

```cpp
#include <UPAMesh.h>

UPAMesh mesh;

void handleReceive(uint32_t from, const String& msg) {
  Serial.printf("from %u: %s\n", from, msg.c_str());
}

void setup() {
  Serial.begin(115200);
  mesh.setStationConfig("FactoryWiFi", "password123");
  mesh.onReceive(handleReceive);
  mesh.begin(UPA_MESH_BRIDGE, "UPAMesh-A", "12345678", 5555, 1);
}

void loop() {
  mesh.loop();
}
```

### Node

```cpp
#include <UPAMesh.h>

UPAMesh mesh;

void handleReceive(uint32_t from, const String& msg) {
  Serial.printf("from %u: %s\n", from, msg.c_str());
}

void setup() {
  Serial.begin(115200);
  mesh.onReceive(handleReceive);
  mesh.begin(UPA_MESH_NODE, "UPAMesh-A", "12345678", 5555, 1);
}

void loop() {
  mesh.loop();

  static unsigned long lastSentAt = 0;
  unsigned long now = millis();
  if (now - lastSentAt >= 5000) {
    mesh.sendToBridge("hello from node");
    lastSentAt = now;
  }
}
```

### Repeater

```cpp
#include <UPAMesh.h>

UPAMesh mesh;

void setup() {
  Serial.begin(115200);
  mesh.begin(UPA_MESH_REPEATER, "UPAMesh-A", "12345678", 5555, 1);
}

void loop() {
  mesh.loop();
}
```

## Dependencies

UPAMesh depends only on `painlessMesh`.

`painlessMesh` itself brings its own internal dependencies such as `ArduinoJson`, `TaskScheduler`, and Async TCP libraries. Those are internal to `painlessMesh` and are not part of the UPAMesh API.
