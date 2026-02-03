#include <UPAMesh.h>

#define MESH_PREFIX "UPA-MESH"
#define MESH_PASSWORD "upa12345"
#define MESH_PORT 5555
#define MESH_CHANNEL 6

#define DEVICE_ID "gateway-1"
#define CONTROL_INTERVAL_MS 10000

UPAMesh mesh(Role::Gateway, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL);

uint32_t lastControlMs = 0;
DynamicJsonDocument controlData(256);

void onReceive(MsgType type, uint32_t from, const JsonDocument& doc) {
    if (type == MsgType::Status) {
        float temp = doc["data"]["temp"] | 0.0f;
        float humidity = doc["data"]["humidity"] | 0.0f;
        uint8_t hops = doc["hopCount"] | 0;
        Serial.printf("[%u] temp=%.1f hum=%.1f hops=%u\n", from, temp, humidity, hops);
    }
}

void onDelivery(uint32_t msgId, uint32_t targetNode, DeliveryStatus status) {
    if (status == DeliveryStatus::Delivered) {
        Serial.printf("[OK] msg %u -> %u\n", msgId, targetNode);
    } else if (status == DeliveryStatus::Failed) {
        Serial.printf("[FAIL] msg %u -> %u\n", msgId, targetNode);
    }
}

void onChangedConnections() {
    Serial.printf("[MESH] nodes=%u repeaters=%u\n", mesh.nodeCount(), mesh.getRepeaterCount());
}

void setup() {
    Serial.begin(115200);
    delay(1000);
    Serial.println("\n=== Gateway ===");

    ReliabilityConfig config;
    config.maxRetries = 3;
    config.adaptiveTimeout = true;
    config.baseTimeoutPerHopMs = 150;
    config.enableHeartbeat = true;
    config.heartbeatIntervalMs = 30000;
    mesh.setConfig(config);

    mesh.onReceive(onReceive);
    mesh.onDelivery(onDelivery);
    mesh.onChangedConnections(onChangedConnections);

    mesh.begin();
    Serial.printf("ID: %u\n", mesh.nodeId());
}

void loop() {
    mesh.loop();

    uint32_t now = millis();
    if (now - lastControlMs >= CONTROL_INTERVAL_MS) {
        lastControlMs = now;

        auto nodes = mesh.getNodeList();
        if (!nodes.empty()) {
            uint32_t target = nodes.front();
            
            controlData.clear();
            controlData["relay"] = random(0, 2) == 1;
            controlData["value"] = random(0, 100);

            mesh.send(target, MsgType::Control, controlData);
        }
    }
}
