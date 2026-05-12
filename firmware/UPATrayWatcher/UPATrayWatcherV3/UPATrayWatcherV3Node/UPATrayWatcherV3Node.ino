#include <DHT.h>
#include <WiFi.h>
#include <AsyncTCP.h>
#include <ESPAsyncWebServer.h>
#include <LittleFS.h>
#include <Preferences.h>

#include "esp_system.h"

#include <freertos/FreeRTOS.h>
#include <freertos/task.h>
#include "esp_task_wdt.h"

#include "Config.h"

#include <Wire.h>
#include <VL53L0X.h>
#include "esp_private/periph_ctrl.h"
#include "soc/periph_defs.h"

DHT dht(PIN_DHT, DHT_TYPE);
TwoWire I2C_A = TwoWire(0);
TwoWire I2C_B = TwoWire(1);
VL53L0X distanceSensor1;
VL53L0X distanceSensor2;
AsyncWebServer server(HTTP_PORT);
Preferences configPrefs;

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
volatile unsigned long trayHoldMs = DEFAULT_TRAY_HOLD_MS;

volatile uint8_t activeAlarmPattern = ALARM_PATTERN_NONE;

volatile bool sensorDataUpdated = false;
TaskHandle_t vl53l0xTaskHandle = NULL;

uint8_t lastResetReason = ESP_RST_POWERON;
RTC_DATA_ATTR uint32_t bootCount = 0;
RTC_DATA_ATTR uint32_t lastCleanUptimeSec = 0;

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
  lastResetReason = esp_reset_reason();
  printResetReason();
  initConfig();

#if ENABLE_WEB_SERVER
  initWebServer();
  bootCount++;
  Serial.printf("[RH] setup: bootCount=%lu reason=%u uptime=%lu\n", bootCount, lastResetReason, lastCleanUptimeSec);
  resetHistoryAddRecord(lastResetReason, lastCleanUptimeSec);
#else
  bootCount++;
  Serial.printf("[RH] setup: bootCount=%lu reason=%u uptime=%lu\n", bootCount, lastResetReason, lastCleanUptimeSec);
  resetHistoryAddRecord(lastResetReason, lastCleanUptimeSec);
#endif
  initRelay();
  initAlarm();
  initDHT22();

  xTaskCreatePinnedToCore(vl53l0xTask, "vl53l0x", 4096, NULL, 2, &vl53l0xTaskHandle, 1);

  esp_task_wdt_config_t twdtConfig = {
    .timeout_ms = 30000,
    .idle_core_mask = 0,
    .trigger_panic = false,
  };
  esp_task_wdt_reconfigure(&twdtConfig);
}

void loop() {
  const unsigned long now = millis();
  bool shouldPrint = false;

  if (now - lastDHTReadAt >= DHT_READ_INTERVAL_MS) {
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

  static uint32_t lastUptimeSave = 0;
  if (now - lastUptimeSave >= RESET_HISTORY_UPTIME_SAVE_MS) {
    lastUptimeSave = now;
    lastCleanUptimeSec = now / 1000;
  }
}
