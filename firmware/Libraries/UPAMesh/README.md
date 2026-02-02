# UPAMesh

UPAMesh is a thin wrapper around painlessMesh that standardizes JSON payloads and simplifies mesh usage for ESP32 firmware. It provides a minimal API for periodic data, realtime events, and receive handling.

## Features

- Role-based mesh setup: `node`, `gateway`, `repeater`
- Standard payload envelope for consistent data flow
- Simple API without TaskScheduler usage in sketches
- Periodic data with per-type intervals

## Dependencies

UPAMesh relies on these libraries (already included in this repo):

- `Painless_Mesh`
- `ArduinoJson`
- `TaskScheduler`

## Payload Format

UPAMesh wraps your data into this envelope:

```json
{
  "type": "status|control|hello|ack|event",
  "role": "node|gateway|repeater",
  "deviceId": "device-1",
  "nodeId": 123456789,
  "ts": 123456,
  "data": { "any": "payload" }
}
```

Fields:
- `type`: message category (required, set via enum in code)
- `role`: node role (required)
- `deviceId`: fixed identity (required)
- `nodeId`: mesh node ID (auto)
- `ts`: millis timestamp (auto)
- `data`: your payload (free structure)

## API

```cpp
UPAMesh(Role role,
        const char* deviceId,
        const char* prefix,
        const char* password,
        uint16_t port,
        uint8_t channel);

enum class MsgType : uint8_t { Status, Control, Hello, Ack, Event, Unknown };

void begin();
void loop();

bool setPeriodic(MsgType type, uint32_t intervalMs);
bool setPeriodicData(MsgType type, const JsonDocument& data);
bool enablePeriodic(MsgType type, bool enabled);
bool broadcastNow(MsgType type, const JsonDocument& data);
bool sendNow(uint32_t to, MsgType type, const JsonDocument& data);

void onReceive(const std::function<void(MsgType type, uint32_t from, const JsonDocument& doc)>& cb);

uint32_t nodeId() const;
const char* deviceId() const;
Role role() const;
```

Behavior:
- `setPeriodic()` enables periodic broadcast for a message type.
- `setPeriodicData()` updates the payload used for periodic broadcast.
- `broadcastNow()` and `sendNow()` transmit immediately for realtime events.
- `onReceive()` delivers message type, sender, and parsed payload.

## Roles

- **Gateway**: root node of the mesh.
- **Node**: standard mesh participant.
- **Repeater**: same behavior as node; used as relay in your topology.

## Basic Example

```cpp
#include <ArduinoJson.h>
#include <UPAMesh.h>

static const char* MESH_PREFIX = "UPA-MESH";
static const char* MESH_PASSWORD = "upa12345";
static const uint16_t MESH_PORT = 5555;
static const uint8_t MESH_CHANNEL = 6;
static const char* DEVICE_ID = "node-1";
static const uint32_t STATUS_INTERVAL_MS = 2000;

UPAMesh mesh(UPAMesh::Role::Node,
             DEVICE_ID,
             MESH_PREFIX,
             MESH_PASSWORD,
             MESH_PORT,
             MESH_CHANNEL);

void setup() {
  Serial.begin(115200);

  mesh.onReceive([](UPAMesh::MsgType type, uint32_t from, const JsonDocument& doc) {
    serializeJson(doc, Serial);
    Serial.println();
  });

  StaticJsonDocument<128> data;
  data["state"] = "ok";
  data["temp"] = 4.2;
  mesh.setPeriodic(UPAMesh::MsgType::Status, STATUS_INTERVAL_MS);
  mesh.setPeriodicData(UPAMesh::MsgType::Status, data);

  mesh.begin();
}

void loop() {
  mesh.loop();
}
```

## Examples

See the examples folder:

- `examples/basic/basic.ino`
- `examples/gateway/gateway.ino`
- `examples/node/node.ino`
- `examples/repeater/repeater.ino`

## Notes

- Use a consistent `deviceId` per device.
- Prefer small JSON payloads for mesh efficiency.
- Call `setData()` only when data changes for better performance.

## License

MIT (see library metadata).
