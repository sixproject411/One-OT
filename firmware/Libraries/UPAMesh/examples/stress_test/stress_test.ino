#include <UPAMesh.h>

#define MESH_PREFIX "UPA-MESH"
#define MESH_PASSWORD "upa12345"
#define MESH_PORT 5555
#define MESH_CHANNEL 6

#define DEVICE_ID "stress-test"
#define TEST_DURATION_MS 60000
#define BURST_SIZE 10
#define BURST_INTERVAL_MS 1000

UPAMesh mesh(Role::Node, DEVICE_ID, MESH_PREFIX, MESH_PASSWORD, MESH_PORT, MESH_CHANNEL);

uint32_t testStartMs = 0;
uint32_t lastBurstMs = 0;
uint32_t totalSent = 0;
uint32_t totalDelivered = 0;
uint32_t totalFailed = 0;
uint32_t totalQueued = 0;
bool testRunning = false;
bool testComplete = false;

DynamicJsonDocument testData(256);

void onDelivery(uint32_t msgId, uint32_t targetNode, DeliveryStatus status) {
    switch (status) {
        case DeliveryStatus::Delivered:
            totalDelivered++;
            break;
        case DeliveryStatus::Failed:
            totalFailed++;
            break;
        case DeliveryStatus::Queued:
            totalQueued++;
            break;
        default:
            break;
    }
}

void onReceive(MsgType type, uint32_t from, const JsonDocument& doc) {
    (void)type;
    (void)from;
    (void)doc;
}

void onNodeConnected(uint32_t nodeId) {
    Serial.printf("[MESH] Node connected: %u\n", nodeId);
    if (!testRunning && !testComplete) {
        Serial.println("[TEST] Starting stress test in 3 seconds...");
        delay(3000);
        testRunning = true;
        testStartMs = millis();
        lastBurstMs = testStartMs;
        Serial.println("[TEST] Stress test started!");
    }
}

void onChangedConnections() {
    Serial.printf("[MESH] Topology changed, nodes=%u\n", mesh.nodeCount());
}

void runBurst() {
    auto nodes = mesh.getNodeList();
    if (nodes.empty()) {
        Serial.println("[TEST] No nodes available for burst");
        return;
    }

    uint32_t targetNode = nodes.front();

    Serial.printf("[BURST] Sending %d messages to node %u\n", BURST_SIZE, targetNode);

    for (int i = 0; i < BURST_SIZE; i++) {
        testData.clear();
        testData["seq"] = totalSent;
        testData["burst_idx"] = i;
        testData["ts"] = millis();
        testData["payload"] = "stress_test_data_payload_for_testing";

        uint32_t msgId = mesh.send(targetNode, MsgType::Event, testData);
        if (msgId > 0) {
            totalSent++;
        }
    }

    Serial.printf("[BURST] Sent %u total, pending=%u, queued=%u\n",
        totalSent, mesh.getPendingCount(), mesh.getQueueSize());
}

void printFinalReport() {
    Serial.println("\n");
    Serial.println("╔══════════════════════════════════════════════════════════╗");
    Serial.println("║              STRESS TEST FINAL REPORT                    ║");
    Serial.println("╠══════════════════════════════════════════════════════════╣");

    uint32_t duration = millis() - testStartMs;
    float deliveryRate = totalSent > 0 ? (float)totalDelivered / (float)totalSent * 100.0f : 0.0f;
    float failureRate = totalSent > 0 ? (float)totalFailed / (float)totalSent * 100.0f : 0.0f;
    float throughput = duration > 0 ? (float)totalSent / ((float)duration / 1000.0f) : 0.0f;

    Serial.printf("║  Test Duration:     %10u ms                        ║\n", duration);
    Serial.printf("║  Messages Sent:     %10u                           ║\n", totalSent);
    Serial.printf("║  Messages Delivered:%10u                           ║\n", totalDelivered);
    Serial.printf("║  Messages Failed:   %10u                           ║\n", totalFailed);
    Serial.printf("║  Messages Queued:   %10u                           ║\n", totalQueued);
    Serial.printf("║  Delivery Rate:     %10.1f %%                        ║\n", deliveryRate);
    Serial.printf("║  Failure Rate:      %10.1f %%                        ║\n", failureRate);
    Serial.printf("║  Throughput:        %10.1f msg/s                    ║\n", throughput);
    Serial.println("╠══════════════════════════════════════════════════════════╣");

    NetworkStats netStats = mesh.getNetworkStats();
    Serial.printf("║  Network Nodes:     %10u (active: %u)              ║\n",
        netStats.totalNodes, netStats.activeNodes);
    Serial.printf("║  Avg Latency:       %10.1f ms                       ║\n", netStats.avgNetworkLatency);
    Serial.printf("║  Overall Delivery:  %10.1f %%                        ║\n",
        netStats.overallDeliveryRate * 100.0f);
    Serial.println("╠══════════════════════════════════════════════════════════╣");

    if (deliveryRate >= 95.0f) {
        Serial.println("║  RESULT: EXCELLENT - System is highly reliable          ║");
    } else if (deliveryRate >= 85.0f) {
        Serial.println("║  RESULT: GOOD - System is reliable                       ║");
    } else if (deliveryRate >= 70.0f) {
        Serial.println("║  RESULT: FAIR - Some reliability issues                  ║");
    } else {
        Serial.println("║  RESULT: POOR - Significant reliability problems         ║");
    }

    Serial.println("╚══════════════════════════════════════════════════════════╝");
    Serial.println("\n");

    Serial.println("Detailed Stats JSON:");
    Serial.println(mesh.statsToJson(true));
}

void setup() {
    Serial.begin(115200);
    delay(1000);
    Serial.println("\n=== UPAMesh Stress Test ===");
    Serial.println("This test will send burst messages and measure reliability.");
    Serial.printf("Test duration: %u ms\n", TEST_DURATION_MS);
    Serial.printf("Burst size: %d messages\n", BURST_SIZE);
    Serial.printf("Burst interval: %u ms\n", BURST_INTERVAL_MS);
    Serial.println("Waiting for mesh connection...\n");

    ReliabilityConfig config;
    config.maxRetries = 3;
    config.baseTimeoutMs = 500;
    config.exponentialBackoff = true;
    config.backoffMultiplier = 2.0f;
    config.maxBackoffMs = 5000;
    config.maxQueueSize = 100;
    config.maxPendingMessages = 50;
    config.enableHeartbeat = false;
    mesh.setConfig(config);

    mesh.onReceive(onReceive);
    mesh.onDelivery(onDelivery);
    mesh.onNodeConnected(onNodeConnected);
    mesh.onChangedConnections(onChangedConnections);

    mesh.begin();

    Serial.printf("Node ID: %u\n", mesh.nodeId());
}

void loop() {
    mesh.loop();

    if (!testRunning || testComplete) {
        return;
    }

    uint32_t now = millis();
    uint32_t elapsed = now - testStartMs;

    if (elapsed >= TEST_DURATION_MS) {
        testRunning = false;
        testComplete = true;

        Serial.println("\n[TEST] Test duration complete, waiting for pending messages...");
        delay(5000);

        printFinalReport();
        return;
    }

    if (now - lastBurstMs >= BURST_INTERVAL_MS) {
        lastBurstMs = now;
        runBurst();

        float progress = (float)elapsed / (float)TEST_DURATION_MS * 100.0f;
        Serial.printf("[PROGRESS] %.1f%% complete\n", progress);
    }
}
