#define _TASK_THREAD_SAFE 1
#include <Preferences.h>
#include <UPAMesh.h>
#include "Config.h"

UPAMesh mesh;
Preferences meshPrefs;
String meshPrefix = "";
String meshPassword = "";
uint16_t meshPort = 0;
uint8_t meshChannel = DEFAULT_MESH_CHANNEL;
String serialInputBuffer = "";

static uint8_t scanBridgeChannel() {
  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  delay(MESH_SCAN_PREPARE_DELAY_MS);

  int n = WiFi.scanNetworks(false, true, false, 300, 0, meshPrefix.c_str(), nullptr);
  if (n == WIFI_SCAN_FAILED) {
    Serial.println("[SCAN] failed");
    WiFi.scanDelete();
    return 0;
  }

  uint8_t bestChannel = 0;
  int bestRssi = -1000;

  for (int i = 0; i < n; i++) {
    String ssid = WiFi.SSID(i);
    if (!ssid.startsWith(meshPrefix)) {
      continue;
    }

    uint8_t channel = WiFi.channel(i);
    int rssi = WiFi.RSSI(i);
    Serial.printf("[SCAN] found mesh AP ch=%u rssi=%d\n", channel, rssi);

    if (rssi > bestRssi) {
      bestRssi = rssi;
      bestChannel = channel;
    }
  }

  WiFi.scanDelete();

  if (bestChannel == 0) {
    Serial.printf("[SCAN] no mesh AP, keeping NVS channel %u\n", meshChannel);
    return 0;
  }

  Serial.printf("[SCAN] using channel %u\n", bestChannel);
  meshPrefs.begin("mesh-cfg", false);
  meshPrefs.putUChar("chan", bestChannel);
  meshPrefs.end();
  return bestChannel;
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  initMeshPrefs();
  {
    uint8_t detectedMeshChannel = scanBridgeChannel();
    if (detectedMeshChannel > 0) {
      meshChannel = detectedMeshChannel;
    }
  }
  mesh.setDebugMsgTypes(ERROR | STARTUP | MESH_STATUS);
  mesh.begin(UPA_MESH_REPEATER, meshPrefix.c_str(), meshPassword.c_str(), meshPort, meshChannel, 1);
}

void loop() {
  handleSerialInput();
  mesh.loop();

  const unsigned long now = millis();
  static unsigned long bridgeLostAt = 0;

  if (mesh.isBridgeConnected()) {
    bridgeLostAt = 0;
  } else if (bridgeLostAt == 0) {
    bridgeLostAt = now;
  } else if (now > 10000UL && now - bridgeLostAt >= BRIDGE_LOST_TIMEOUT_MS) {
    Serial.printf("[REPEATER] bridge lost %lums, rebooting\n", BRIDGE_LOST_TIMEOUT_MS);
    delay(100);
    ESP.restart();
  }
}
