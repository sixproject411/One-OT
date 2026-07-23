#include <DHT.h>
#include <Preferences.h>
#include "esp_system.h"
#include "Config.h"
#include <UPAMesh.h>
#include <FirebaseJson.h>
#include <WiFi.h>
#include <LittleFS.h>
#include <DNSServer.h>
#include <AsyncTCP.h>
#include <ESPAsyncWebServer.h>
#include <Update.h>

DHT dht(PIN_DHT, DHT_TYPE);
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
volatile uint16_t trayDetectThresholdRaw = TRAY_DETECT_THRESHOLD_RAW;
volatile unsigned long sensorDebounceMs = SENSOR_DEBOUNCE_MS;
volatile bool sensorInvert1 = DEFAULT_SENSOR_INVERT_1;
volatile bool sensorInvert2 = DEFAULT_SENSOR_INVERT_2;

volatile float currentTemperature = 0.0;
volatile float currentHumidity = 0.0;
volatile uint16_t currentSensor1Raw = 0;
volatile uint16_t currentSensor2Raw = 0;

bool dhtReadOk = false;
volatile bool sensor1Ok = false;
volatile bool sensor2Ok = false;
volatile bool sensor1ReadOk = false;
volatile bool sensor2ReadOk = false;
bool temperatureReadOk = false;
bool humidityReadOk = false;
bool sensorSubsystemFault = false;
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

uint8_t lastResetReason = ESP_RST_POWERON;
uint32_t bootCount = 0;
bool resetReasonSent = false;
bool meshDropped = false;

const unsigned long foreverMuteSentinel = 2147483647UL;

struct CrashContext {
  uint32_t magic;
  uint16_t version;
  uint16_t length;
  uint32_t bootCount;
  uint32_t uptimeMs;
  uint32_t freeHeap;
  uint32_t minFreeHeap;
  int32_t core;
  uint32_t pc;
  uint8_t backtraceLen;
  bool backtraceCorrupt;
  bool backtraceContinues;
  uint32_t backtrace[CRASH_BACKTRACE_MAX];
  char reason[CRASH_REASON_MAX_LEN];
};

RTC_NOINIT_ATTR CrashContext previousCrashContext;

static bool crashContextAvailable = false;
static bool crashContextAwaitingAck = false;
static unsigned long lastCrashReportAttemptAt = 0;
static uint32_t observedMinFreeHeap = 0;
static unsigned long lastHeapMonitorAt = 0;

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
  initConfigButton();
  initConfig();
  initMeshPrefs();
  initDeviceId();
  showAllConfig();
  const bool startPortalRequested = shouldStartConfigPortal();
  xTaskCreatePinnedToCore(buttonTask, "ButtonTask", 4096, NULL, 1, NULL, 0);
  if (startPortalRequested) {
    startConfigPortal();
    return;
  }
  {
    unsigned long pendingMuteDurationMs = loadPendingMute();
    if (pendingMuteDurationMs > 0) {
      mutedUntil = pendingMuteDurationMs >= foreverMuteSentinel
                     ? UINT32_MAX
                     : millis() + pendingMuteDurationMs;
      clearPendingMute();
    }
  }
  disableCore1WDT();
  lastResetReason = esp_reset_reason();
  initCrashLog();
  printResetReason();
  printPreviousCrashContext();
  bootCount++;
  saveBootCount();
  Serial.printf("BOOT: count: %lu| reason: %u| device: %s\n", bootCount, lastResetReason, currentDeviceId.c_str());
  initRelay();
  initAlarm();
  initDHT22();
  initAnalogSensors();

  mesh.onReceive(handleMeshReceive);
  mesh.onDroppedConnection([](uint32_t) {
    meshDropped = true;
  });
  mesh.setDebugMsgTypes(ERROR | STARTUP | MESH_STATUS);
  mesh.begin(UPA_MESH_NODE, meshPrefix.c_str(), meshPassword.c_str(), meshPort, meshChannel, 1);
}

void loop() {
  unsigned long now = millis();

  if (configPortalActive()) {
    return;
  }

  handleSerialInput();
  mesh.loop();
  updateHeapMonitor(now);

  bool shouldPrint = false;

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

  if (updateAnalogSensorsIfDue(now)) {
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

  if (mutedUntil != UINT32_MAX && mutedUntil > 0 && now >= mutedUntil) {
    clearPendingMute();
    mutedUntil = 0;
  }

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
  sendPendingCrashContextIfDue(now);
}
