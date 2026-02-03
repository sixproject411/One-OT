#include <UPAMesh.h>

#define MESH_PREFIX "UPA-MESH"
#define MESH_PASSWORD "upa12345"
#define MESH_PORT 5555
#define MESH_CHANNEL 6

#define DEVICE_ID "node-1"
#define STATUS_INTERVAL_MS 5000

UPAMesh mesh(Role::Node, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL);

uint32_t lastStatusMs = 0;
DynamicJsonDocument statusData(256);

void onReceive(MsgType type, uint32_t from, const JsonDocument& doc) {
    if (type == MsgType::Control) {
        bool relay = doc["data"]["relay"] | false;
        int value = doc["data"]["value"] | 0;
        Serial.printf("[CTRL] relay=%d value=%d\n", relay, value);

        DynamicJsonDocument ack(64);
        ack["ok"] = true;
        mesh.send(from, MsgType::Ack, ack);
    }
}

void onDelivery(uint32_t msgId, uint32_t targetNode, DeliveryStatus status) {
    if (status == DeliveryStatus::Failed) {
        Serial.printf("[FAIL] msg %u\n", msgId);
    }
}

void onChangedConnections() {
    Serial.printf("[MESH] nodes=%u\n", mesh.nodeCount());
}

void setup() {
    Serial.begin(115200);
    delay(1000);
    Serial.println("\n=== Node ===");

    ReliabilityConfig config;
    config.maxRetries = 3;
    config.adaptiveTimeout = true;
    config.baseTimeoutPerHopMs = 150;
    config.enableHeartbeat = true;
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
    if (now - lastStatusMs >= STATUS_INTERVAL_MS) {
        lastStatusMs = now;

        statusData.clear();
        statusData["temp"] = random(20, 35);
        statusData["humidity"] = random(40, 80);
        statusData["uptime"] = now / 1000;

        mesh.broadcast(MsgType::Status, statusData);
    }
}
