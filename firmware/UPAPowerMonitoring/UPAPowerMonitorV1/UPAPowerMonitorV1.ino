#include <Arduino.h>
#include <math.h>
#include <string.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <Preferences.h>
#include <time.h>
#include <sys/time.h>
#include <esp_sntp.h>
#include <LittleFS.h>
#include <AsyncTCP.h>
#include <ESPAsyncWebServer.h>
#include <Update.h>
#include <ArduinoJson.h>
#include <ModbusMaster.h>

#define ENABLE_USER_AUTH
#define ENABLE_DATABASE
#include "../../UPATrayWatcher/libraries/ESP_SSLClient/src/ESP_SSLClient.h"
#include "../../UPATrayWatcher/libraries/FirebaseClient/src/FirebaseClient.h"

#include "Config.h"
#include "PowerMeterDecoders.h"

struct PowerReading {
  float voltage = NAN;
  float current = NAN;
  float power = NAN;
  float energy = NAN;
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
uint32_t nextPollAt = 0;
bool pollRequested = true;

Preferences powerPrefs;
String stationSsid;
String stationPassword;
String deviceId;
String firebaseEmail;
String firebasePassword;
unsigned long nextWifiAttemptAt = 0;
unsigned long nextNtpAttemptAt = 0;
bool wifiWasConnected = false;
bool wifiAttemptActive = false;
bool timeReady = false;
bool ntpSynced = false;
bool fbInitialized = false;
bool reportedForConnection = false;
bool reportedInFlight = false;
uint32_t latestRevision = 0;
uint32_t latestInFlightRevision = 0;
uint32_t latestPublishedRevision = 0;
bool latestInFlight = false;
uint32_t firebaseSessionGeneration = 0;
bool otaRestartPending = false;
bool otaUploadRejected = false;
unsigned long otaRestartAt = 0;

using FirebaseAsyncClient = AsyncClientClass;
WiFiClientSecure sslClient;
FirebaseAsyncClient firebaseClient(sslClient);
FirebaseApp firebaseApp;
RealtimeDatabase Database;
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
void setPortalRequestFlag();
uint64_t epochMillis();
bool isValidDeviceId(const String &value);
bool isPortalClient(AsyncWebServerRequest *request);
void timeavailable(struct timeval *timeValue);

void setup() {
  Serial.begin(SERIAL_BAUD);
  delay(100);
  Serial.printf("UPA Power Monitor V1 | %s | AP + STA\n", PowerMeterProfile::NAME);

  modbusSerial.begin(MODBUS_BAUD, MODBUS_SERIAL_CONFIG, RS485_RX_PIN, RS485_TX_PIN);
  if (RS485_DE_RE_PIN >= 0) {
    pinMode(RS485_DE_RE_PIN, OUTPUT);
    digitalWrite(RS485_DE_RE_PIN, LOW);
    modbus.preTransmission([]() {
      digitalWrite(RS485_DE_RE_PIN, HIGH);
    });
    modbus.postTransmission([]() {
      digitalWrite(RS485_DE_RE_PIN, LOW);
    });
  }
  modbus.begin(MODBUS_SLAVE_ID, modbusSerial);

  WiFi.mode(WIFI_AP_STA);
  initNetworkConfig();
  WiFi.softAPConfig(AP_IP, AP_GATEWAY, AP_SUBNET);
  WiFi.softAP(AP_SSID, AP_PASSWORD);
  Serial.printf("AP ready: %s at %s\n", AP_SSID, WiFi.softAPIP().toString().c_str());

  beginLocalWeb();
  nextPollAt = millis();
}

void loop() {
  serviceSerialCli();
  serviceNetwork();
  handleFirebaseTasks();

  if (otaRestartPending && static_cast<long>(millis() - otaRestartAt) >= 0) {
    ESP.restart();
  }

  const uint32_t now = millis();
  if (pollRequested || static_cast<int32_t>(now - nextPollAt) >= 0) {
    pollRequested = false;
    nextPollAt = now + POLL_INTERVAL_MS;
    pollPowerMeter();
  }
}
