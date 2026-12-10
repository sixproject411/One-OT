#include <Arduino.h>
#include <math.h>
#include <string.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <Preferences.h>
#include <time.h>
#include <sys/time.h>
#include <esp_sntp.h>
#include <esp_mac.h>
#include <LittleFS.h>
#include <AsyncTCP.h>
#include <ESPAsyncWebServer.h>
#include <Update.h>
#include <esp_ota_ops.h>
#include <ArduinoJson.h>
#include <ModbusMaster.h>

#define ENABLE_USER_AUTH
#define ENABLE_DATABASE
#define ENABLE_FIRESTORE
#define ENABLE_OTA
#include <ESP_SSLClient.h>
#include <FirebaseClient.h>

#include "Config.h"
#include "Diagnostics.h"
#include "HistoryPolicy.h"
#include "PowerMeterDecoders.h"

struct PowerReading {
  float voltage = NAN;
  float voltageRN = NAN;
  float voltageSN = NAN;
  float voltageTN = NAN;
  float voltageRS = NAN;
  float voltageST = NAN;
  float voltageTR = NAN;
  float voltageLLAvg = NAN;
  float current = NAN;
  float currentR = NAN;
  float currentS = NAN;
  float currentT = NAN;
  float power = NAN;
  float powerR = NAN;
  float powerS = NAN;
  float powerT = NAN;
  float powerAvg = NAN;
  float energy = NAN;
  float energyLwbp = NAN;
  float energyWbp = NAN;
  int activeTariffRate = -1;
  float powerFactor = NAN;
  float frequency = NAN;
  bool hasGoodReading = false;
  bool energyAvailable = false;
  String quality = "never";
  String error = "No reading yet";
  uint64_t timestamp = 0;
};

struct SlaveSlot {
  char deviceId[24] = "";
  uint8_t slaveId = 1;
  bool isPrimary = false;
  bool discovered = false;
  uint8_t consecutiveFailures = 0;
  PowerReading reading;
  uint32_t latestRevision = 0;
  uint32_t latestPublishedRevision = 0;
  bool reportedForConnection = false;
};

ModbusMaster modbus;
HardwareSerial modbusSerial(1);
AsyncWebServer webServer(80);
PowerReading lastReading;
SlaveSlot slaveSlots[MAX_MODBUS_SLAVES];
char DEVICE_ID[24] = "UPA-PWR-001";
uint32_t nextPollAt = 0;
bool pollRequested = true;
bool pollSweepActive = false;
uint8_t activePollSlot = 0;
bool primaryRetryPending = false;
uint32_t nextSlaveStepAt = 0;
RuntimePowerConfig runtimePowerConfig;
String lastControlRequestId;
String pendingControlAckRequestId;
String pendingControlAckState;
String pendingControlAckError;
unsigned long nextControlPollAt = 0;
bool controlRequestInFlight = false;
bool controlStatusInFlight = false;
bool otaInProgress = false;
bool otaStatusInFlight = false;
String otaRequestId;
String otaVersion;
String otaPath;
bool otaRetryPending = false;
uint8_t otaRecoveryRetryCount = 0;
unsigned long otaRetryNotBefore = 0;
int otaLastProgress = -1;
String otaPendingState;
int otaPendingProgress = -1;
String otaPendingError;
String otaStatusSentState;
int otaStatusSentProgress = -1;
String otaStatusSentError;

Preferences powerPrefs;
String stationSsid;
String stationPassword;
unsigned long nextWifiAttemptAt = 0;
unsigned long nextNtpAttemptAt = 0;
bool wifiWasConnected = false;
bool wifiAttemptActive = false;
bool timeReady = false;
bool ntpSynced = false;
bool fbInitialized = false;
bool firebaseReadyLogged = false;
bool reportedForConnection = false;
bool reportedInFlight = false;
uint32_t latestRevision = 0;
uint32_t latestInFlightRevision = 0;
uint32_t latestPublishedRevision = 0;
bool latestInFlight = false;
bool latestDeliveryHealthy = false;
uint32_t firebaseSessionGeneration = 0;
bool restartPending = false;
bool otaUploadRejected = false;
unsigned long restartAt = 0;
bool portalMode = false;
unsigned long portalStartedAt = 0;
bool configButtonPressed = false;
unsigned long configButtonPressedAt = 0;

using FirebaseAsyncClient = AsyncClientClass;
WiFiClientSecure sslClient;
FirebaseAsyncClient firebaseClient(sslClient);
FirebaseApp firebaseApp;
RealtimeDatabase Database;
Firestore::Documents FirestoreDocs;
UserAuth *firebaseAuth = nullptr;

void beginLocalWeb();
void serviceSerialCli();
void pollPowerMeter();
void pollPowerMeterSlot(uint8_t slotIndex);
void initSlaveSlots();
void syncSlaveSlotIds();
void buildReadingJson(JsonDocument &doc);
void buildReadingJsonFor(const PowerReading &reading, JsonDocument &doc);
void setPollResult(const PowerReading &reading);
void setSlotPollResult(uint8_t slotIndex, const PowerReading &reading);
bool isUsable(float value);
void initNetworkConfig();
void serviceNetwork();
void handleFirebaseTasks();
void serviceDiagnosticsHistory();
void servicePowerHistory();
void powerHistoryOnFirebaseSessionShutdown();
void servicePowerDailyHistory();
void powerDailyHistoryOnFirebaseSessionShutdown();
void startConfigPortal();
void serviceConfigButton();
void scheduleRestart(unsigned long delayMs);
void clearStationConfig();
uint64_t epochMillis();
bool isPortalClient(AsyncWebServerRequest *request);
void timeavailable(struct timeval *timeValue);
void loadRuntimePowerConfig();
void configureModbus();
void serviceRemoteControl();
void processOtaCommand(const String &requestId, const String &version, const String &path);
void serviceOtaStatus();
void otaOnFirebaseSessionShutdown();
void savePowerConfig(const String &ssid, const String &pass);
static void serviceOtaRetry();
static String controlPath(const char *leaf);
static void writeControlStatus(const String &requestId, const char *state, const String &error);
static bool isSemanticVersion(const String &version);
static bool hasOtaCapablePartition();

static void initDeviceIdentity() {
  uint8_t mac[6] = { 0 };
  esp_efuse_mac_get_default(mac);
  char macStr[18];
  snprintf(macStr, sizeof(macStr), "%02x:%02x:%02x:%02x:%02x:%02x",
           mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);

  const char *knownId = nullptr;
  if (strcmp(macStr, "a4:f0:0f:67:a5:f0") == 0 || strcmp(macStr, "70:4b:ca:46:c6:88") == 0) {
    knownId = "UPA-PWR-001";
  } else if (strcmp(macStr, "f4:2d:c9:87:80:24") == 0) {
    knownId = "UPA-PWR-002";
  }

  String resolved;
  if (knownId != nullptr) {
    resolved = knownId;
  } else {
    powerPrefs.begin(CONFIG_NAMESPACE, false);
    const String savedId = powerPrefs.getString("deviceId", "");
    if (savedId.startsWith("UPA-PWR-") && savedId.length() < sizeof(DEVICE_ID)) {
      resolved = savedId;
    } else {
      resolved = DEFAULT_DEVICE_ID;
      powerPrefs.putString("deviceId", resolved);
    }
    powerPrefs.end();
  }
  strlcpy(DEVICE_ID, resolved.c_str(), sizeof(DEVICE_ID));
  Serial.printf("Device identity: mac=%s deviceId=%s\n", macStr, DEVICE_ID);
}

static int parseDeviceUnitNumber(const char *id) {
  if (id == nullptr) return 1;
  const char *prefix = "UPA-PWR-";
  const size_t prefixLen = strlen(prefix);
  if (strncmp(id, prefix, prefixLen) != 0) return 1;
  const int parsed = atoi(id + prefixLen);
  return parsed > 0 ? parsed : 1;
}

void syncSlaveSlotIds() {
  const uint8_t baseSlave = runtimePowerConfig.modbusSlaveId >= 1 ? runtimePowerConfig.modbusSlaveId : 1;
  for (uint8_t i = 0; i < MAX_MODBUS_SLAVES; i++) {
    const uint16_t candidate = static_cast<uint16_t>(baseSlave) + i;
    slaveSlots[i].slaveId = candidate <= 247 ? static_cast<uint8_t>(candidate) : 247;
  }
}

void initSlaveSlots() {
  const int unitNumber = parseDeviceUnitNumber(DEVICE_ID);
  // Gateway 1 (UPA-PWR-001): secondary slaves map to UPA-PWR-002..006.
  // Gateway 2 (UPA-PWR-002): keeps UPA-PWR-002 as slot 0 and maps secondary slaves to UPA-PWR-007..011
  // so it never collides with Gateway 1's 6-slave block.
  const int secondaryStartNumber = (unitNumber == 2) ? 7 : (unitNumber + 1);

  for (uint8_t i = 0; i < MAX_MODBUS_SLAVES; i++) {
    slaveSlots[i] = SlaveSlot();
    if (i == 0) {
      strlcpy(slaveSlots[i].deviceId, DEVICE_ID, sizeof(slaveSlots[i].deviceId));
      slaveSlots[i].isPrimary = true;
      slaveSlots[i].discovered = true;
    } else {
      snprintf(slaveSlots[i].deviceId, sizeof(slaveSlots[i].deviceId), "UPA-PWR-%03d",
               secondaryStartNumber + (i - 1));
      slaveSlots[i].isPrimary = false;
      slaveSlots[i].discovered = false;
    }
  }
  syncSlaveSlotIds();
  Serial.printf("Multi-slave slots ready (max %u): %s(id%u)..%s(id%u)\n",
                static_cast<unsigned int>(MAX_MODBUS_SLAVES),
                slaveSlots[0].deviceId, static_cast<unsigned int>(slaveSlots[0].slaveId),
                slaveSlots[MAX_MODBUS_SLAVES - 1].deviceId,
                static_cast<unsigned int>(slaveSlots[MAX_MODBUS_SLAVES - 1].slaveId));
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  delay(100);
  initDeviceIdentity();
  diagnosticsBegin();
  loadRuntimePowerConfig();
  initSlaveSlots();
  Serial.printf("UPA Power Monitor V1 | %s | %s\n", runtimePowerConfig.meterProfile.c_str(), DEVICE_ID);
  if (!isSemanticVersion(String(FIRMWARE_VERSION))) {
    Serial.printf("Invalid firmware version contract: %s\n", FIRMWARE_VERSION);
#if defined(UPA_PM_RELEASE_BUILD)
    Serial.println("Release build halted: UPA_PM_FIRMWARE_VERSION must be exact semver X.Y.Z");
    while (true) delay(1000);
#endif
  }

#if UPA_PM_READING_MODE == UPA_PM_READING_MODE_REAL
  configureModbus();
  if (RS485_DE_RE_PIN >= 0) {
    pinMode(RS485_DE_RE_PIN, OUTPUT);
    digitalWrite(RS485_DE_RE_PIN, LOW);
    modbus.preTransmission([]() {
      digitalWrite(RS485_DE_RE_PIN, HIGH);
      delayMicroseconds(500);
    });
    modbus.postTransmission([]() {
      delayMicroseconds(600);
      digitalWrite(RS485_DE_RE_PIN, LOW);
    });
  }
#else
  Serial.println("PM reading source: dummy");
#endif
  pinMode(CONFIG_BUTTON_PIN, INPUT_PULLUP);
  pinMode(CONFIG_LED_PIN, OUTPUT);
  digitalWrite(CONFIG_LED_PIN, LOW);
  initNetworkConfig();
  beginLocalWeb();
  nextPollAt = millis();
}

void loop() {
  diagnosticsLoop();
  diagnosticsCheckpoint("serial");
  serviceSerialCli();
  diagnosticsCheckpoint("button");
  serviceConfigButton();
  diagnosticsCheckpoint("network");
  serviceNetwork();
  diagnosticsCheckpoint("firebase");
  handleFirebaseTasks();

  if (portalMode && millis() - portalStartedAt >= CONFIG_PORTAL_TIMEOUT_MS) {
    powerPrefs.begin(CONFIG_NAMESPACE, false);
    powerPrefs.remove("portal");
    powerPrefs.end();
    Serial.println("Config portal timed out; rebooting normal mode");
    scheduleRestart(0);
  }

  if (restartPending && static_cast<long>(millis() - restartAt) >= 0) {
    ESP.restart();
  }

  const uint32_t now = millis();
  if (!pollSweepActive && (pollRequested || static_cast<int32_t>(now - nextPollAt) >= 0)) {
    pollRequested = false;
    pollSweepActive = true;
    activePollSlot = 0;
    primaryRetryPending = false;
    nextSlaveStepAt = now;
  }

  if (pollSweepActive && static_cast<int32_t>(millis() - nextSlaveStepAt) >= 0) {
    const uint8_t targetSlot = activePollSlot < MAX_MODBUS_SLAVES ? activePollSlot : 0;
    diagnosticsCheckpoint("poll");
    pollPowerMeterSlot(targetSlot);
    diagnosticsCheckpoint("poll-done");
    if (activePollSlot == 0 && slaveSlots[0].consecutiveFailures > 0 && slaveSlots[0].reading.hasGoodReading) {
      primaryRetryPending = true;
    }
    activePollSlot++;
    if (activePollSlot == MAX_MODBUS_SLAVES && primaryRetryPending) {
      primaryRetryPending = false;
      nextSlaveStepAt = millis() + INTER_SLAVE_GAP_MS;
    } else if (activePollSlot >= MAX_MODBUS_SLAVES) {
      pollSweepActive = false;
      // Schedule next poll AFTER full sweep finishes so Modbus timeouts
      // never starve WiFi, NTP, Firebase RTDB, Remote Config, or OTA tasks.
      nextPollAt = millis() + runtimePowerConfig.pollIntervalMs;
    } else {
      nextSlaveStepAt = millis() + INTER_SLAVE_GAP_MS;
    }
  }
}
