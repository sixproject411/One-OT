#define ENABLE_USER_AUTH
#define ENABLE_FIRESTORE
#define ENABLE_DATABASE

#include <FirebaseClient.h>
#include <Preferences.h>
#include <WiFiManager.h>

#include "Config.h"

#ifdef TEST_MODE
#else
#include <PZEM004Tv30.h>
#endif

volatile float sensorVoltage = 0;
volatile float sensorCurrent = 0;
volatile float sensorPower = 0;
volatile float sensorEnergy = 0;
volatile float sensorFrequency = 0;
volatile float sensorPowerFactor = 0;
volatile float sensorCost = 0;

TaskHandle_t sensorTaskHandle;
TaskHandle_t firebaseTaskHandle;
WiFiManager wm;
bool wifiConnected = false;
String apName = "EnergyMonitor-" + String(DEVICE_ID);

#include "ExampleFunctions.h"

#ifdef TEST_MODE
#else
PZEM004Tv30 pzem(Serial2, PZEM_RX_PIN, PZEM_TX_PIN);
#endif

SSL_CLIENT ssl_client;

using AsyncClient = AsyncClientClass;
AsyncClient aClient(ssl_client);

UserAuth user_auth(API_KEY, USER_EMAIL, USER_PASSWORD, 3000);
FirebaseApp app;
Firestore::Documents Docs;
RealtimeDatabase Database;

AsyncResult firestoreResult;
AsyncResult databaseResult;
AsyncResult commandResult;

void setup() {
  Serial.begin(115200);
  randomSeed(analogRead(0));

  WiFi.mode(WIFI_STA);
  wm.setConfigPortalBlocking(false);
  wm.setConfigPortalTimeout(0);

  if (wm.autoConnect(apName.c_str())) {
    wifiConnected = true;
    Serial.println("WiFi connected");
    Serial.print("IP: ");
    Serial.println(WiFi.localIP());
  } else {
    wifiConnected = false;
    Serial.println("Portal active");
  }

  initSensor();
  configTime(7 * 3600, 0, "pool.ntp.org");

  xTaskCreatePinnedToCore(sensorTask, "SensorTask", 16384, NULL, 2, &sensorTaskHandle, 0);
  xTaskCreatePinnedToCore(firebaseTask, "FirebaseTask", 16384, NULL, 1, &firebaseTaskHandle, 1);

  Serial.println("ESP32 RTOS Energy Monitoring Started!");
  Serial.print("Device ID: ");
  Serial.println(DEVICE_ID);
#ifdef TEST_MODE
  Serial.println("Mode: TEST");
#else
  Serial.println("Mode: SENSOR");
#endif
}

void loop() {
  wm.process();

  if (WiFi.status() == WL_CONNECTED) {
    if (!wifiConnected) {
      wifiConnected = true;
      Serial.println("WiFi reconnected");
      Serial.print("IP: ");
      Serial.println(WiFi.localIP());
      wm.stopWebPortal();
    }
  } else {
    if (wifiConnected) {
      wifiConnected = false;
      Serial.println("WiFi disconnected");
    }

    if (!wm.getWebPortalActive()) {
      wm.startWebPortal();
      Serial.println("Portal started");
    }
  }

  vTaskDelay(100 / portTICK_PERIOD_MS);
}
