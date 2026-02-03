#include <UPAMesh.h>

#define MESH_PREFIX "UPA-MESH"
#define MESH_PASSWORD "upa12345"
#define MESH_PORT 5555
#define MESH_CHANNEL 6

#define DEVICE_ID "repeater-1"
#define STATS_INTERVAL_MS 30000

UPAMesh mesh(Role::Repeater, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL);

uint32_t lastStatsMs = 0;
uint32_t messagesRelayed = 0;

void onReceive(MsgType type, uint32_t from, const JsonDocument& doc) {
    const char* typeStr = "unknown";
    switch (type) {
        case MsgType::Status: typeStr = "status"; break;
        case MsgType::Control: typeStr = "control"; break;
        case MsgType::Hello: typeStr = "hello"; break;
        case MsgType::Ack: typeStr = "ack"; break;
        case MsgType::Event: typeStr = "event"; break;
        default: break;
    }

    uint8_t hopCount = doc["hopCount"] | 0;
    Serial.printf("[RELAY] type=%s from=%u hops=%u\n", typeStr, from, hopCount);
    messagesRelayed++;
}

void onPathReceived(uint32_t from, const PathInfo& path) {
    Serial.printf("[PATH] from=%u hops=%u path=", from, path.hopCount);
    for (size_t i = 0; i < path.nodes.size(); i++) {
        if (i > 0) Serial.print("->");
        Serial.print(path.nodes[i]);
    }
    Serial.println();
}

void onNodeConnected(uint32_t nodeId) {
    Serial.printf("[MESH] Node connected: %u\n", nodeId);
}

void onNodeDisconnected(uint32_t nodeId) {
    Serial.printf("[MESH] Node disconnected: %u\n", nodeId);
}

void onChangedConnections() {
    Serial.printf("[MESH] Topology changed, nodes=%u\n", mesh.nodeCount());
    
    auto nodes = mesh.getNodeList();
    Serial.print("  Connected: ");
    for (auto nid : nodes) {
        Serial.printf("%u ", nid);
    }
    Serial.println();
}

void printStats() {
    Serial.println("\n========== REPEATER STATS ==========");
    Serial.printf("Repeater ID: %u\n", mesh.nodeId());
    Serial.printf("Device ID: %s\n", mesh.deviceId());
    Serial.printf("Messages Relayed: %u\n", messagesRelayed);
    Serial.printf("Connected Nodes: %u\n", mesh.nodeCount());
    
    NetworkStats ns = mesh.getNetworkStats();
    Serial.printf("Network Nodes: %u (active=%u)\n", ns.totalNodes, ns.activeNodes);
    Serial.printf("Avg Latency: %.1fms\n", ns.avgNetworkLatency);
    Serial.printf("Avg Hops: %.1f\n", ns.avgHopCount);
    
    Serial.printf("Pending: %u, Queued: %u\n", mesh.getPendingCount(), mesh.getQueueSize());
    Serial.println("=====================================\n");
}

void setup() {
    Serial.begin(115200);
    delay(1000);
    Serial.println("\n=== Reliable Repeater Example ===");
    Serial.println("This node will relay messages between Gateway and Nodes.");
    Serial.println("Path tracking is enabled for visibility.\n");

    ReliabilityConfig config;
    config.maxRetries = 3;
    config.baseTimeoutMs = 500;
    config.exponentialBackoff = true;
    config.adaptiveTimeout = true;
    config.baseTimeoutPerHopMs = 150;
    config.enableHeartbeat = false;
    mesh.setConfig(config);

    mesh.onReceive(onReceive);
    mesh.onPathReceived(onPathReceived);
    mesh.onNodeConnected(onNodeConnected);
    mesh.onNodeDisconnected(onNodeDisconnected);
    mesh.onChangedConnections(onChangedConnections);

    mesh.begin();

    Serial.printf("Repeater ID: %u\n", mesh.nodeId());
    Serial.println("Waiting for mesh connections...\n");
}

void loop() {
    mesh.loop();

    uint32_t now = millis();
    if (now - lastStatsMs >= STATS_INTERVAL_MS) {
        lastStatsMs = now;
        printStats();
    }
}
