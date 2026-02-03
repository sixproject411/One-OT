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

    uint8_t hopCount = doc["hopCount"] | 0;
    Serial.printf("[RX] type=%s from=%u hops=%u\n", typeStr, from, hopCount);

    if (type == MsgType::Status) {
        float temp = doc["data"]["temp"] | 0.0f;
        float humidity = doc["data"]["humidity"] | 0.0f;
        Serial.printf("  temp=%.1f humidity=%.1f\n", temp, humidity);
    }

    PathInfo path = mesh.getLastMessagePath();
    if (path.hopCount > 0) {
        Serial.printf("  path: %s\n", mesh.pathToString(path).c_str());
    }
}

void onPathReceived(uint32_t from, const PathInfo& path) {
    Serial.printf("[PATH] from=%u hops=%u\n", from, path.hopCount);
    Serial.printf("  route: ");
    for (size_t i = 0; i < path.nodes.size(); i++) {
        if (i > 0) Serial.print(" -> ");
        
        if (mesh.isRepeater(path.nodes[i])) {
            Serial.printf("[R]%u", path.nodes[i]);
        } else {
            Serial.print(path.nodes[i]);
        }
    }
    Serial.println(" -> Gateway");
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

    uint8_t hops = mesh.getHopCountTo(targetNode);
    Serial.printf("[DELIVERY] msgId=%u target=%u status=%s hops=%u\n", 
        msgId, targetNode, statusStr, hops);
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

void printDetailedStats() {
    Serial.println("\n╔══════════════════════════════════════════════════════════╗");
    Serial.println("║              NETWORK STATUS DASHBOARD                    ║");
    Serial.println("╠══════════════════════════════════════════════════════════╣");

    NetworkStats ns = mesh.getNetworkStats();
    Serial.printf("║  Nodes: %u total (%u active, %u dead)                    \n",
        ns.totalNodes, ns.activeNodes, ns.deadNodes);
    Serial.printf("║  Repeaters: %u total (%u active)                         \n",
        ns.totalRepeaters, ns.activeRepeaters);
    Serial.printf("║  Delivery Rate: %.1f%%                                   \n",
        ns.overallDeliveryRate * 100.0f);
    Serial.printf("║  Avg Latency: %.1f ms                                    \n",
        ns.avgNetworkLatency);
    Serial.printf("║  Avg Hops: %.1f                                          \n",
        ns.avgHopCount);
    Serial.printf("║  Pending: %u  Queued: %u                                 \n",
        mesh.getPendingCount(), mesh.getQueueSize());

    Serial.println("╠══════════════════════════════════════════════════════════╣");
    Serial.println("║  NODES                                                   ║");
    Serial.println("╠══════════════════════════════════════════════════════════╣");

    auto aliveNodes = mesh.getAliveNodes();
    for (uint32_t nid : aliveNodes) {
        NodeStats stats = mesh.getNodeStats(nid);
        PathInfo path = mesh.getPathTo(nid);
        
        const char* qualityStr = "?";
        switch (stats.quality) {
            case ConnectionQuality::Excellent: qualityStr = "★★★"; break;
            case ConnectionQuality::Good: qualityStr = "★★☆"; break;
            case ConnectionQuality::Fair: qualityStr = "★☆☆"; break;
            case ConnectionQuality::Poor: qualityStr = "☆☆☆"; break;
            case ConnectionQuality::Dead: qualityStr = "DEAD"; break;
        }

        Serial.printf("║  [%u] %s hops=%u latency=%.0fms loss=%.0f%%\n",
            nid, qualityStr, stats.avgHopCount, stats.avgLatencyMs, 
            stats.packetLossRate * 100.0f);
        
        if (path.hopCount > 0) {
            Serial.printf("║    path: %s\n", mesh.pathToString(path).c_str());
        }
    }

    auto deadNodes = mesh.getDeadNodes();
    if (!deadNodes.empty()) {
        Serial.println("║  Dead nodes:");
        for (uint32_t nid : deadNodes) {
            Serial.printf("║    [%u] DEAD\n", nid);
        }
    }

    Serial.println("╠══════════════════════════════════════════════════════════╣");
    Serial.println("║  REPEATERS                                               ║");
    Serial.println("╠══════════════════════════════════════════════════════════╣");

    auto repeaters = mesh.getAllRepeaters();
    if (repeaters.empty()) {
        Serial.println("║  No repeaters detected yet                              ║");
    } else {
        for (const auto& rep : repeaters) {
            const char* qualityStr = "?";
            switch (rep.quality) {
                case ConnectionQuality::Excellent: qualityStr = "EXCELLENT"; break;
                case ConnectionQuality::Good: qualityStr = "GOOD"; break;
                case ConnectionQuality::Fair: qualityStr = "FAIR"; break;
                case ConnectionQuality::Poor: qualityStr = "POOR"; break;
                case ConnectionQuality::Dead: qualityStr = "DEAD"; break;
            }

            Serial.printf("║  [R] %u - %s\n", rep.repeaterId, qualityStr);
            Serial.printf("║      relayed=%u avgHop=%.1f alive=%s\n",
                rep.messagesRelayed, rep.avgHopPosition, rep.isAlive ? "yes" : "no");
        }
    }

    auto deadRepeaters = mesh.getDeadRepeaters();
    if (!deadRepeaters.empty()) {
        Serial.println("║  Dead repeaters:");
        for (uint32_t rid : deadRepeaters) {
            Serial.printf("║    [R] %u DEAD\n", rid);
        }
    }

    Serial.println("╚══════════════════════════════════════════════════════════╝\n");
}

void setup() {
    Serial.begin(115200);
    delay(1000);
    Serial.println("\n=== Reliable Gateway Example ===");
    Serial.println("Path tracking and repeater monitoring enabled.\n");

    ReliabilityConfig config;
    config.maxRetries = 3;
    config.baseTimeoutMs = 500;
    config.exponentialBackoff = true;
    config.adaptiveTimeout = true;
    config.baseTimeoutPerHopMs = 150;
    config.defaultExpectedHops = 2;
    config.maxBackoffMs = 8000;
    config.enableHeartbeat = true;
    config.heartbeatIntervalMs = 30000;
    config.deadNodeThresholdMs = 90000;
    mesh.setConfig(config);

    mesh.onReceive(onReceive);
    mesh.onPathReceived(onPathReceived);
    mesh.onDelivery(onDelivery);
    mesh.onNodeConnected(onNodeConnected);
    mesh.onNodeDisconnected(onNodeDisconnected);
    mesh.onChangedConnections(onChangedConnections);

    mesh.begin();

    Serial.printf("Gateway ID: %u\n", mesh.nodeId());
    Serial.println("Waiting for mesh connections...\n");
}

void loop() {
    mesh.loop();

    uint32_t now = millis();

    if (now - lastControlMs >= CONTROL_INTERVAL_MS) {
        lastControlMs = now;

        auto nodes = mesh.getNodeList();
        if (!nodes.empty()) {
            uint32_t targetNode = nodes.front();
            uint8_t hops = mesh.getHopCountTo(targetNode);

            controlData.clear();
            controlData["relay"] = random(0, 2) == 1;
            controlData["target"] = random(1, 100);
            controlData["timestamp"] = now;

            uint32_t msgId = mesh.send(targetNode, MsgType::Control, controlData,
                [hops](uint32_t mid, uint32_t to, DeliveryStatus status) {
                    if (status == DeliveryStatus::Delivered) {
                        Serial.printf("[OK] Control delivered to %u (%u hops)\n", to, hops);
                    } else if (status == DeliveryStatus::Failed) {
                        Serial.printf("[FAIL] Control failed to %u (%u hops)\n", to, hops);
                    }
                });

            Serial.printf("[TX] Control to %u msgId=%u expectedHops=%u\n", 
                targetNode, msgId, hops);
        }
    }

    if (now - lastStatsMs >= STATS_INTERVAL_MS) {
        lastStatsMs = now;
        printDetailedStats();
    }
}
