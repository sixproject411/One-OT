# UPAMesh

UPAMesh is a thin wrapper around painlessMesh that standardizes JSON payloads and simplifies mesh usage for ESP32 firmware. It provides a minimal API: set data, send or broadcast, receive, and optional auto-broadcast on an interval.

## Features

- Role-based mesh setup: `node`, `gateway`, `repeater`
- Standard payload envelope for consistent data flow
- Simple API without TaskScheduler usage in sketches
- Auto-broadcast at a fixed interval (optional)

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
        uint8_t channel,
        uint32_t intervalMs);

enum class MsgType : uint8_t { Status, Control, Hello, Ack, Event, Unknown };

void begin();
void loop();

bool setData(const JsonDocument& data, MsgType type);
bool broadcast();
bool send(uint32_t to);

void onReceive(const std::function<void(const JsonDocument&)>& cb);
static bool isType(const JsonDocument& doc, MsgType expected);
static MsgType getType(const JsonDocument& doc);

uint32_t nodeId() const;
const char* deviceId() const;
Role role() const;
```

Behavior:
- `setData()` copies the JSON into an internal buffer.
- If `intervalMs > 0`, UPAMesh auto-broadcasts the latest data at that interval.
- `broadcast()` and `send()` transmit immediately using the latest data.
- `onReceive()` delivers parsed JSON messages to your callback.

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
static const uint32_t INTERVAL_MS = 2000;

UPAMesh mesh(UPAMesh::Role::Node,
             DEVICE_ID,
             MESH_PREFIX,
             MESH_PASSWORD,
             MESH_PORT,
             MESH_CHANNEL,
             INTERVAL_MS);

void setup() {
  Serial.begin(115200);

  mesh.onReceive([](const JsonDocument& doc) {
    serializeJson(doc, Serial);
    Serial.println();
  });

  StaticJsonDocument<128> data;
  data["state"] = "ok";
  data["temp"] = 4.2;
  mesh.setData(data, UPAMesh::MsgType::Status);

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
