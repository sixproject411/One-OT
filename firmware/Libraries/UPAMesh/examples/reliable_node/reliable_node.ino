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
    Serial.printf("[RX] type=%s from=%u\n", 
        type == MsgType::Control ? "control" : "other", from);

    if (type == MsgType::Control) {
        bool relay = doc["data"]["relay"] | false;
        uint32_t target = doc["data"]["target"] | 0;

        Serial.printf("  relay=%d target=%u\n", relay, target);

        DynamicJsonDocument ackData(128);
        ackData["ok"] = true;
        ackData["relay"] = relay;
        ackData["target"] = target;

        mesh.send(from, MsgType::Ack, ackData, [](uint32_t msgId, uint32_t to, DeliveryStatus status) {
            const char* statusStr = "unknown";
            switch (status) {
                case DeliveryStatus::Delivered: statusStr = "delivered"; break;
                case DeliveryStatus::Failed: statusStr = "failed"; break;
                case DeliveryStatus::Queued: statusStr = "queued"; break;
                case DeliveryStatus::Sent: statusStr = "sent"; break;
                default: break;
            }
            Serial.printf("[ACK] msgId=%u to=%u status=%s\n", msgId, to, statusStr);
        });
    }
}

void onDelivery(uint32_t msgId, uint32_t targetNode, DeliveryStatus status) {
    const char* statusStr = "unknown";
    switch (status) {
        case DeliveryStatus::Pending: statusStr = "pending"; break;
        case DeliveryStatus::Sent: statusStr = "sent"; break;
        case DeliveryStatus::Delivered: statusStr = "delivered"; break;
        case DeliveryStatus::Failed: statusStr = "failed"; break;
        case DeliveryStatus::Queued: statusStr = "queued"; break;
    }
    Serial.printf("[DELIVERY] msgId=%u target=%u status=%s\n", msgId, targetNode, statusStr);
}

void onNodeConnected(uint32_t nodeId) {
    Serial.printf("[MESH] Node connected: %u\n", nodeId);
}

void onNodeDisconnected(uint32_t nodeId) {
    Serial.printf("[MESH] Node disconnected: %u\n", nodeId);
}

void onChangedConnections() {
    Serial.printf("[MESH] Topology changed, nodes=%u\n", mesh.nodeCount());
}

void setup() {
    Serial.begin(115200);
    delay(1000);
    Serial.println("\n=== Reliable Node Example ===");

    ReliabilityConfig config;
    config.maxRetries = 3;
    config.baseTimeoutMs = 500;
    config.exponentialBackoff = true;
    config.backoffMultiplier = 2.0f;
    config.maxBackoffMs = 5000;
    config.enableHeartbeat = true;
    config.heartbeatIntervalMs = 30000;
    mesh.setConfig(config);

    mesh.onReceive(onReceive);
    mesh.onDelivery(onDelivery);
    mesh.onNodeConnected(onNodeConnected);
    mesh.onNodeDisconnected(onNodeDisconnected);
    mesh.onChangedConnections(onChangedConnections);

    mesh.begin();

    Serial.printf("Node ID: %u\n", mesh.nodeId());
}

void loop() {
    mesh.loop();

    uint32_t now = millis();
    if (now - lastStatusMs >= STATUS_INTERVAL_MS) {
        lastStatusMs = now;

        statusData.clear();
        statusData["temp"] = random(20, 35);
        statusData["humidity"] = random(40, 80);
        statusData["voltage"] = 3.3f + (random(0, 100) / 1000.0f);
        statusData["uptime"] = now / 1000;

        uint32_t msgId = mesh.broadcast(MsgType::Status, statusData);
        Serial.printf("[TX] Broadcast status msgId=%u\n", msgId);

        NetworkStats netStats = mesh.getNetworkStats();
        Serial.printf("[STATS] nodes=%u/%u delivery=%.1f%% latency=%.1fms pending=%u queued=%u\n",
            netStats.activeNodes, netStats.totalNodes,
            netStats.overallDeliveryRate * 100.0f,
            netStats.avgNetworkLatency,
            mesh.getPendingCount(),
            mesh.getQueueSize());
    }
}
