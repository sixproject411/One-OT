#include <DHT.h>
#include <Preferences.h>
#include "esp_system.h"
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>
#include "Config.h"
#include <Wire.h>
#include <VL53L0X.h>
#include "esp_private/periph_ctrl.h"
#include "soc/periph_defs.h"
#include <UPAMesh.h>
#include <FirebaseJson.h>

DHT dht(PIN_DHT, DHT_TYPE);
TwoWire I2C_A = TwoWire(0);
TwoWire I2C_B = TwoWire(1);
VL53L0X distanceSensor1;
VL53L0X distanceSensor2;
Preferences configPrefs;
Preferences meshPrefs;
UPAMesh mesh;
String meshPrefix = "";
String meshPassword = "";
uint16_t meshPort = 0;
uint8_t meshChannel = DEFAULT_MESH_CHANNEL;
String currentDeviceId = DEVICE_ID;
String serialInputBuffer = "";

volatile unsigned long nodeSendIntervalMs = NODE_SEND_INTERVAL_MS;
volatile unsigned long dhtReadIntervalMs = DHT_READ_INTERVAL_MS;
volatile uint16_t trayDetectThresholdMm = TRAY_DETECT_THRESHOLD_MM;
volatile unsigned long sensorDebounceMs = SENSOR_DEBOUNCE_MS;

volatile float currentTemperature = 0.0;
volatile float currentHumidity = 0.0;
volatile uint16_t currentDistance1Mm = 0;
volatile uint16_t currentDistance2Mm = 0;

bool dhtReadOk = false;
volatile bool distanceSensor1Ok = false;
volatile bool distanceSensor2Ok = false;
volatile bool distance1ReadOk = false;
volatile bool distance2ReadOk = false;
volatile bool distance1TimedOut = false;
volatile bool distance2TimedOut = false;
volatile bool distance1OutOfRange = false;
volatile bool distance2OutOfRange = false;
bool temperatureReadOk = false;
bool humidityReadOk = false;
volatile bool i2cBus1Irrecoverable = false;
volatile bool i2cBus2Irrecoverable = false;
volatile bool i2cBusIrrecoverable = false;
bool sensor1StableDetected = false;
bool sensor2StableDetected = false;
bool slotS1Occupied = false;
bool slotS2Occupied = false;
bool alarmActive = false;

unsigned long lastDHTReadAt = 0;
volatile unsigned long slotS1StartedAt = 0;
volatile unsigned long slotS2StartedAt = 0;
volatile unsigned long sensor1FaultStartedAt = 0;
volatile unsigned long sensor2FaultStartedAt = 0;
volatile unsigned long mutedUntil = 0;
volatile unsigned long trayHoldMs = DEFAULT_TRAY_HOLD_MS;

volatile uint8_t activeAlarmPattern = ALARM_PATTERN_NONE;

volatile bool sensorDataUpdated = false;
TaskHandle_t vl53l0xTaskHandle = NULL;

uint8_t lastResetReason = ESP_RST_POWERON;
uint32_t bootCount = 0;
bool resetReasonSent = false;
bool meshDropped = false;

static uint8_t scanBridgeChannel() {
  for (uint8_t attempt = 1; attempt <= MESH_SCAN_RETRY_COUNT; attempt++) {
    WiFi.mode(WIFI_STA);
    WiFi.disconnect();
    delay(MESH_SCAN_PREPARE_DELAY_MS);

    int n = WiFi.scanNetworks(false, true, false, 300, 0);
    if (n == WIFI_SCAN_FAILED) {
      Serial.printf("[SCAN] failed attempt %u/%u\n", attempt, MESH_SCAN_RETRY_COUNT);
      WiFi.scanDelete();
    } else {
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

      if (bestChannel > 0) {
        Serial.printf("[SCAN] using channel %u on attempt %u/%u\n", bestChannel, attempt, MESH_SCAN_RETRY_COUNT);
        meshPrefs.begin("mesh-cfg", false);
        meshPrefs.putUChar("chan", bestChannel);
        meshPrefs.end();
        return bestChannel;
      }
    }

    if (attempt < MESH_SCAN_RETRY_COUNT) {
      Serial.printf("[SCAN] no mesh AP on attempt %u/%u, retrying in %lums\n", attempt, MESH_SCAN_RETRY_COUNT, MESH_SCAN_RETRY_DELAY_MS);
      WiFi.mode(WIFI_OFF);
      delay(MESH_SCAN_RETRY_DELAY_MS);
    }
  }

  Serial.printf("[SCAN] no mesh AP after %u attempts, keeping NVS channel %u\n", MESH_SCAN_RETRY_COUNT, meshChannel);
  return 0;
}

const unsigned long buzzerPatternS1[BUZZER_PATTERN_S1_LEN] = {
  150UL,
  150UL,
  150UL,
  150UL,
  150UL,
  800UL,
};
const unsigned long buzzerPatternS2[BUZZER_PATTERN_S2_LEN] = {
  150UL,
  50UL,
  150UL,
  300UL,
  150UL,
  50UL,
  150UL,
  300UL,
  150UL,
  50UL,
  150UL,
  800UL,
};

volatile unsigned long warningThresholds[WARN_STAGE_COUNT] = {
  DEFAULT_WARN_THRESHOLD_1_MS,
  DEFAULT_WARN_THRESHOLD_2_MS,
  DEFAULT_WARN_THRESHOLD_3_MS,
  DEFAULT_WARN_THRESHOLD_4_MS,
  DEFAULT_WARN_THRESHOLD_5_MS,
};

void setup() {
  Serial.begin(SERIAL_BAUD);
  disableCore1WDT();
  lastResetReason = esp_reset_reason();
  printResetReason();
  initConfig();
  initMeshPrefs();
  initDeviceId();
  {
    uint8_t detectedMeshChannel = scanBridgeChannel();
    if (detectedMeshChannel > 0) {
      meshChannel = detectedMeshChannel;
    }
  }
  bootCount++;
  saveBootCount();
  Serial.printf("[NODE] bootCount=%lu reason=%u\n", bootCount, lastResetReason);
  initRelay();
  initAlarm();
  initDHT22();

  preClearI2CBuses();

  xTaskCreatePinnedToCore(vl53l0xTask, "vl53l0x", 4096, NULL, 2, &vl53l0xTaskHandle, 1);

  mesh.onReceive(handleMeshReceive);
  mesh.onDroppedConnection([](uint32_t) {
    meshDropped = true;
  });
  mesh.setDebugMsgTypes(ERROR | STARTUP | MESH_STATUS);
  mesh.begin(UPA_MESH_NODE, meshPrefix.c_str(), meshPassword.c_str(), meshPort, meshChannel, 1);
}

void loop() {
  handleSerialInput();
  mesh.loop();

  const unsigned long now = millis();
  static unsigned long bridgeLostAt = 0;
  bool shouldPrint = false;

  if (mesh.isBridgeConnected()) {
    bridgeLostAt = 0;
  } else if (bridgeLostAt == 0) {
    bridgeLostAt = now;
  } else if (now > 10000UL && now - bridgeLostAt >= BRIDGE_LOST_TIMEOUT_MS) {
    Serial.printf("[NODE] bridge lost %lums, rebooting\n", BRIDGE_LOST_TIMEOUT_MS);
    delay(100);
    ESP.restart();
  }

  if (now - lastDHTReadAt >= dhtReadIntervalMs) {
    lastDHTReadAt = now;
    float temp, hum;
    dhtReadOk = readDHT22(temp, hum);
    temperatureReadOk = dhtReadOk;
    humidityReadOk = dhtReadOk;
    if (dhtReadOk) {
      currentTemperature = temp;
      currentHumidity = hum;
    }
    shouldPrint = true;
  }

  if (sensorDataUpdated) {
    sensorDataUpdated = false;
    shouldPrint = true;
  }

  updateTrayAlarm(now);
  updateLamps(now);

  if (shouldPrint) {
    printSensorLine();
  }

  updateAlarm();
  updateIndicator();
  updateLocate(now);

  static unsigned long lastNodeSendAt = 0;
  static uint8_t lastSentAlarm = ALARM_PATTERN_NONE;
  static bool meshFirstConnected = false;
  if (!meshFirstConnected && mesh.getNodeList().size() > 0) {
    meshFirstConnected = true;
    sendNodeStatus();
    lastNodeSendAt = millis();
  }
  if (meshDropped && mesh.isBridgeConnected()) {
    meshDropped = false;
    resetNodeStatusFlags();
    sendNodeStatus();
    lastNodeSendAt = millis();
  }
  if (activeAlarmPattern != lastSentAlarm) {
    sendNodeStatus();
    lastSentAlarm = activeAlarmPattern;
    lastNodeSendAt = millis();
  }
  if (meshFirstConnected && now - lastNodeSendAt >= nodeSendIntervalMs) {
    sendNodeStatus();
    lastNodeSendAt = now;
  }
}
