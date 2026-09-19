#include <Arduino.h>
#include <math.h>
#include <string.h>
#include <WiFi.h>
#include <LittleFS.h>
#include <AsyncTCP.h>
#include <ESPAsyncWebServer.h>
#include <ArduinoJson.h>
#include <ModbusMaster.h>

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
  uint32_t timestamp = 0;
};

ModbusMaster modbus;
HardwareSerial modbusSerial(1);
AsyncWebServer webServer(80);
PowerReading lastReading;
uint32_t nextPollAt = 0;
bool pollRequested = true;

void beginLocalWeb();
void serviceSerialCli();
void pollPowerMeter();
void buildReadingJson(JsonDocument &doc);
void setPollResult(const PowerReading &reading);
bool isUsable(float value);

void setup() {
  Serial.begin(SERIAL_BAUD);
  delay(100);
  Serial.printf("UPA Power Monitor V1 | %s | local-only\n", PowerMeterProfile::NAME);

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

  WiFi.mode(WIFI_AP);
  WiFi.softAPConfig(AP_IP, AP_GATEWAY, AP_SUBNET);
  WiFi.softAP(AP_SSID, AP_PASSWORD);
  Serial.printf("AP ready: %s at %s\n", AP_SSID, WiFi.softAPIP().toString().c_str());

  beginLocalWeb();
  nextPollAt = millis();
}

void loop() {
  serviceSerialCli();

  const uint32_t now = millis();
  if (pollRequested || static_cast<int32_t>(now - nextPollAt) >= 0) {
    pollRequested = false;
    nextPollAt = now + POLL_INTERVAL_MS;
    pollPowerMeter();
  }
}
