#include <UPAMesh.h>

#define MESH_PREFIX "UPA-MESH"
#define MESH_PASSWORD "upa12345"
#define MESH_PORT 5555
#define MESH_CHANNEL 6

#define DEVICE_ID "gateway-1"
#define CONTROL_INTERVAL_MS 10000
#define STATS_INTERVAL_MS 5000

UPAMesh mesh(Role::Gateway, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL);

uint32_t lastControlMs = 0;
uint32_t lastStatsMs = 0;
DynamicJsonDocument controlData(256);

void onReceive(MsgType type, uint32_t from, const JsonDocument& doc) {
    const char* typeStr = "unknown";
    switch (type) {
        case MsgType::Status: typeStr = "status"; break;
        case MsgType::Ack: typeStr = "ack"; break;
        case MsgType::Hello: typeStr = "hello"; break;
        case MsgType::Event: typeStr = "event"; break;
        default: break;
    }

    Serial.printf("[RX] type=%s from=%u\n", typeStr, from);

    if (type == MsgType::Status) {
        float temp = doc["data"]["temp"] | 0.0f;
        float humidity = doc["data"]["humidity"] | 0.0f;
        float voltage = doc["data"]["voltage"] | 0.0f;
        uint32_t uptime = doc["data"]["uptime"] | 0;

        Serial.printf("  temp=%.1f humidity=%.1f voltage=%.2f uptime=%u\n",
            temp, humidity, voltage, uptime);

        NodeStats ns = mesh.getNodeStats(from);
        Serial.printf("  [node %u] sent=%u acked=%u failed=%u loss=%.1f%% latency=%.1fms\n",
            from, ns.messagesSent, ns.messagesAcked, ns.messagesFailed,
            ns.packetLossRate * 100.0f, ns.avgLatencyMs);
    }

    if (type == MsgType::Ack) {
        bool ok = doc["data"]["ok"] | false;
        Serial.printf("  ack ok=%d\n", ok);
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
    Serial.printf("  Flushing queue for node %u, queued=%u\n", nodeId, mesh.getQueueSize(nodeId));
}

void onNodeDisconnected(uint32_t nodeId) {
    Serial.printf("[MESH] Node disconnected: %u\n", nodeId);
}

void onChangedConnections() {
    Serial.printf("[MESH] Topology changed\n");
    auto nodes = mesh.getNodeList();
    Serial.printf("  Connected nodes (%u): ", nodes.size());
    for (auto nid : nodes) {
        Serial.printf("%u ", nid);
    }
    Serial.println();
}

void printDetailedStats() {
    Serial.println("\n========== NETWORK STATS ==========");

    NetworkStats netStats = mesh.getNetworkStats();
    Serial.printf("Network Overview:\n");
    Serial.printf("  Total Nodes: %u (active=%u, dead=%u)\n",
        netStats.totalNodes, netStats.activeNodes, netStats.deadNodes);
    Serial.printf("  Messages: sent=%u delivered=%u failed=%u queued=%u\n",
        netStats.totalMessagesSent, netStats.totalMessagesDelivered,
        netStats.totalMessagesFailed, netStats.totalMessagesQueued);
    Serial.printf("  Delivery Rate: %.1f%%\n", netStats.overallDeliveryRate * 100.0f);
    Serial.printf("  Avg Latency: %.1f ms\n", netStats.avgNetworkLatency);

    auto aliveNodes = mesh.getAliveNodes();
    if (!aliveNodes.empty()) {
        Serial.println("\nPer-Node Stats:");
        for (uint32_t nid : aliveNodes) {
            NodeStats ns = mesh.getNodeStats(nid);
            const char* qualityStr = "unknown";
            switch (ns.quality) {
                case ConnectionQuality::Excellent: qualityStr = "EXCELLENT"; break;
                case ConnectionQuality::Good: qualityStr = "GOOD"; break;
                case ConnectionQuality::Fair: qualityStr = "FAIR"; break;
                case ConnectionQuality::Poor: qualityStr = "POOR"; break;
                case ConnectionQuality::Dead: qualityStr = "DEAD"; break;
            }
            Serial.printf("  [%u] quality=%s sent=%u acked=%u failed=%u loss=%.1f%% latency=%.1fms\n",
                nid, qualityStr, ns.messagesSent, ns.messagesAcked, ns.messagesFailed,
                ns.packetLossRate * 100.0f, ns.avgLatencyMs);
        }
    }

    auto deadNodes = mesh.getDeadNodes();
    if (!deadNodes.empty()) {
        Serial.printf("\nDead Nodes (%u): ", deadNodes.size());
        for (uint32_t nid : deadNodes) {
            Serial.printf("%u ", nid);
        }
        Serial.println();
    }

    Serial.printf("\nPending: %u, Queued: %u\n", mesh.getPendingCount(), mesh.getQueueSize());
    Serial.println("====================================\n");
}

void setup() {
    Serial.begin(115200);
    delay(1000);
    Serial.println("\n=== Reliable Gateway Example ===");

    ReliabilityConfig config;
    config.maxRetries = 3;
    config.baseTimeoutMs = 500;
    config.exponentialBackoff = true;
    config.backoffMultiplier = 2.0f;
    config.maxBackoffMs = 5000;
    config.enableHeartbeat = true;
    config.heartbeatIntervalMs = 30000;
    config.deadNodeThresholdMs = 90000;
    mesh.setConfig(config);

    mesh.onReceive(onReceive);
    mesh.onDelivery(onDelivery);
    mesh.onNodeConnected(onNodeConnected);
    mesh.onNodeDisconnected(onNodeDisconnected);
    mesh.onChangedConnections(onChangedConnections);

    mesh.begin();

    Serial.printf("Gateway ID: %u\n", mesh.nodeId());
}

void loop() {
    mesh.loop();

    uint32_t now = millis();

    if (now - lastControlMs >= CONTROL_INTERVAL_MS) {
        lastControlMs = now;

        auto nodes = mesh.getNodeList();
        if (!nodes.empty()) {
            uint32_t targetNode = nodes.front();

            controlData.clear();
            controlData["relay"] = random(0, 2) == 1;
            controlData["target"] = random(1, 100);
            controlData["timestamp"] = now;

            uint32_t msgId = mesh.send(targetNode, MsgType::Control, controlData,
                [](uint32_t mid, uint32_t to, DeliveryStatus status) {
                    if (status == DeliveryStatus::Delivered) {
                        Serial.printf("[OK] Control command delivered to %u\n", to);
                    } else if (status == DeliveryStatus::Failed) {
                        Serial.printf("[FAIL] Control command failed to %u\n", to);
                    }
                });

            Serial.printf("[TX] Sending control to %u msgId=%u\n", targetNode, msgId);
        }
    }

    if (now - lastStatsMs >= STATS_INTERVAL_MS) {
        lastStatsMs = now;
        printDetailedStats();
    }
}
