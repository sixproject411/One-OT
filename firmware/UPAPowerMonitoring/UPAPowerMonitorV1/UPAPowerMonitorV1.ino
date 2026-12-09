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

ModbusMaster modbus;
HardwareSerial modbusSerial(1);
AsyncWebServer webServer(80);
PowerReading lastReading;
char DEVICE_ID[24] = "UPA-PWR-001";
uint32_t nextPollAt = 0;
bool pollRequested = true;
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
void buildReadingJson(JsonDocument &doc);
void setPollResult(const PowerReading &reading);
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

void setup() {
  Serial.begin(SERIAL_BAUD);
  delay(100);
  initDeviceIdentity();
  diagnosticsBegin();
  loadRuntimePowerConfig();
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
  if (pollRequested || static_cast<int32_t>(now - nextPollAt) >= 0) {
    pollRequested = false;
    diagnosticsCheckpoint("poll");
    pollPowerMeter();
    diagnosticsCheckpoint("poll-done");
    // Schedule next poll AFTER pollPowerMeter() finishes so Modbus timeouts
    // never starve WiFi, NTP, Firebase RTDB, Remote Config, or OTA tasks.
    nextPollAt = millis() + runtimePowerConfig.pollIntervalMs;
  }
}
