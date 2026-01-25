#define ENABLE_USER_AUTH
#define ENABLE_DATABASE

#include <Arduino.h>
#include <ESP32Servo.h>
#include <EasyButton.h>
#include <FirebaseClient.h>
#include <Preferences.h>
#include <TM1637Display.h>
#include <WiFiManager.h>

#include "Config.h"
#include "ExampleFunctions.h"

char serialBuffer[SERIAL_BUFFER_SIZE];
uint8_t serialBufferIndex = 0;

WiFiManager wm;
bool wifiConnected = false;
unsigned long lastWiFiCheck = 0;
bool portalRunning = false;
unsigned long portalStartTime = 0;

SSL_CLIENT ssl_client, stream_ssl_client;
using AsyncClient = AsyncClientClass;
AsyncClient aClient(ssl_client), streamClient(stream_ssl_client);

UserAuth user_auth(FIREBASE_API_KEY, FIREBASE_USER_EMAIL, FIREBASE_USER_PASSWORD, FIREBASE_AUTH_EXPIRE);
FirebaseApp app;
RealtimeDatabase Database;
AsyncResult streamResult;

String deviceId = "";
String wifiAPName = "";
bool firebaseInitialized = false;

EasyButton sensor(SENSOR_PIN, 35, true, false);
TM1637Display display(DISPLAY_CLK_PIN, DISPLAY_DIO_PIN);
Servo sortingServo;

int biscuitCount = 0;
bool servoDirection = true;
int currentServoAngle = 0;
int countThreshold = DEFAULT_COUNT_THRESHOLD;
int servoHomeAngle = DEFAULT_SERVO_HOME_ANGLE;
int servoSortAngle = DEFAULT_SERVO_SORT_ANGLE;
int sensorDebounceMs = DEFAULT_SENSOR_DEBOUNCE_MS;
uint8_t displayBrightness = DEFAULT_DISPLAY_BRIGHTNESS;
uint8_t currentDisplayDots = 0;

Preferences preferences;

void setup() {
  Serial.begin(BAUDRATE);
  Serial.println("Starting setup...");
  delay(1000);

  disableLoopWDT();

  deviceId = DEVICE_ID;
  wifiAPName = "BiscuitCounter-" + deviceId;
  Serial.println("Device ID: " + deviceId);

  if (!preferences.begin("biscuit-counter", false)) {
    Serial.println("Preferences init failed, halting");
    while (true) {
      delay(1000);
    }
  }
  initializeHardware();
  loadSettings();
  updateDisplay();

  initializeWiFi();

  if (wifiConnected) {
    configTime(25200, 0, "asia.pool.ntp.org", "pool.ntp.org");
    initializeFirebase();
    firebaseInitialized = true;
    listenToSettings();
    listenToCommands();
  }

  Serial.println("Setup complete");
}

void loop() {
  processWiFiManager();
  checkWiFiConnection();

  if (!wifiConnected) {
    static unsigned long lastBlink = 0;
    if (millis() - lastBlink > 250) {
      digitalWrite(LED_BUILTIN, !digitalRead(LED_BUILTIN));
      lastBlink = millis();
    }
  } else if (wifiConnected && !firebaseInitialized) {
    static unsigned long lastBlink = 0;
    if (millis() - lastBlink > 750) {
      digitalWrite(LED_BUILTIN, !digitalRead(LED_BUILTIN));
      lastBlink = millis();
    }
  } else if (wifiConnected && firebaseInitialized) {
    digitalWrite(LED_BUILTIN, HIGH);
  }

  if (!wifiConnected) {
    updateDisplayDots(0);
  } else if (wifiConnected && firebaseInitialized) {
    static unsigned long lastDotToggle = 0;
    static bool dotState = false;
    if (millis() - lastDotToggle > 500) {
      dotState = !dotState;
      updateDisplayDots(dotState ? 0b01000000 : 0b00010000);
      lastDotToggle = millis();
    }
  }

  if (firebaseInitialized && wifiConnected) {
    processFirebaseLoop();

    static unsigned long lastStatusUpdate = 0;
    if (millis() - lastStatusUpdate > 5000) {
      publishStatus();
      lastStatusUpdate = millis();
    }
  }

  updateHardware();
  serialEvent();
}