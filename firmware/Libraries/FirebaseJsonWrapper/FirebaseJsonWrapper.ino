#include <FirebaseJsonWrapper.h>
#include <WiFiClientSecure.h>
#include "WiFiConnectionManager.h"

using namespace FirebaseJsonWrapper;
using AsyncClient = AsyncClientClass;

#define API_KEY "AIzaSyAW9KbhpZXz5A7Vha7PA8IcHo9m58jfMgc"
#define USER_EMAIL "admin@gmail.com"
#define USER_PASSWORD "admin123"
#define PROJECT_ID "ot-upa-insight-testing"
#define DATABASE_URL "https://ot-upa-insight-testing-default-rtdb.firebaseio.com"

WiFiConnectionManager wifiManager;
WiFiClientSecure ssl_client;
AsyncClient aClient(ssl_client, getNetwork(ssl_client));
FirebaseJson fb;

bool isFirebaseReady = false;
unsigned long lastRun = 0;

void setup() {
  Serial.begin(115200);
  Serial.println("\n\n=== FirebaseJsonWrapper Example ===\n");

  WiFiConnectionManager::Config config;
  config.apName = "Device-Setup";
  config.internetCheckIntervalMs = 10000;

  wifiManager.onWiFiConnect([]() {
    Serial.println("EVENT: WiFi Connected");
  });

  wifiManager.onInternetAvailable([]() {
    Serial.println("EVENT: Internet Available! Starting Firebase...");

    configTime(0, 0, "pool.ntp.org");

    fb.begin(aClient, API_KEY, USER_EMAIL, USER_PASSWORD, PROJECT_ID, DATABASE_URL);

    isFirebaseReady = true;
  });

  wifiManager.begin(config);
  Serial.println("System Started. Waiting for Internet...");
}

void loop() {
  wifiManager.loop();

  if (isFirebaseReady) {
    fb.loop();
  }

  if (Serial.available()) {
    String input = Serial.readStringUntil('\n');
    input.trim();

    if (input == "test_rtdb") {
      runRTDBTest();
    } else if (input == "test_firestore") {
      runFirestoreTest();
    } else if (input == "status") {
      printStatus();
    } else if (input == "config") {
      wifiManager.startConfigPortal();
    }
  }
}

void runRTDBTest() {
  if (!fb.isReady()) {
    Serial.println("Error: Firebase not ready");
    return;
  }
  Serial.println("--- Starting RTDB Test ---");

  JsonDocument doc;
  doc["sensor"] = "temp_sensor_1";
  doc["value"] = 25.5;
  doc["ts"] = millis();

  Serial.println("Writing to RTDB: test/sensor");
  fb.rtdb().set("test/sensor", doc, [](AsyncResult& aResult) {
    if (aResult.isError()) {
      Serial.printf("RTDB Write Failed: %s\n", aResult.error().message().c_str());
    } else {
      Serial.println("RTDB Write Success!");
    }
  });

  Serial.println("Reading from RTDB: test/sensor");
  fb.rtdb().get("test/sensor", [](AsyncResult& aResult) {
    JsonDocument readDoc;
    if (RTDBWrapper::toDoc(aResult, readDoc)) {
      Serial.print("RTDB Read Success: ");
      serializeJson(readDoc, Serial);
      Serial.println();
    } else {
      Serial.printf("RTDB Read Failed: %s\n", aResult.error().message().c_str());
    }
  });
}

void runFirestoreTest() {
  if (!fb.isReady()) {
    Serial.println("Error: Firebase not ready");
    return;
  }
  Serial.println("--- Starting Firestore Test ---");

  JsonDocument doc;
  doc["name"] = "Wrapper Test";
  doc["active"] = true;
  doc["config"]["threshold"] = 80;

  doc["location"]["_lat"] = 37.7749;
  doc["location"]["_lng"] = -122.4194;

  Serial.println("Creating Document: tests/wrapper_test_1");
  fb.firestore().createDocument("tests/wrapper_test_1", doc, [](AsyncResult& aResult) {
    if (aResult.isError()) {
      Serial.printf("Firestore Create Failed: %s\n", aResult.error().message().c_str());
    } else {
      Serial.println("Firestore Create Success!");
    }
  });

  JsonDocument patchDoc;
  patchDoc["status"] = "online";
  patchDoc["config"]["mode"] = "turbo";

  Serial.println("Patching Document...");
  fb.firestore().patchDocument("tests/wrapper_test_1", patchDoc, [](AsyncResult& aResult) {
    if (aResult.isError()) {
      Serial.printf("Patch Failed: %s\n", aResult.error().message().c_str());
    } else {
      Serial.println("Patch Success!");
    }
  });

  Serial.println("Reading Document...");
  fb.firestore().getDocument("tests/wrapper_test_1", [](AsyncResult& aResult) {
    JsonDocument readDoc;
    FirestoreToJson::parseResponse(aResult.payload(), readDoc);

    if (!readDoc.isNull()) {
      Serial.print("Firestore Read Flattened: ");
      serializeJson(readDoc, Serial);
      Serial.println();

      if (readDoc.containsKey("_id")) {
        Serial.printf("Doc ID: %s, Updated: %s\n",
                      readDoc["_id"].as<const char*>(),
                      readDoc["_updatedAt"].as<const char*>());
      }
    } else {
      Serial.println("Firestore Read Failed or Empty");
    }
  });
}

void printStatus() {
  Serial.printf("WiFi: %d, Internet: %d, FirebaseReady: %d\n",
                wifiManager.isWiFiConnected(),
                wifiManager.isInternetConnected(),
                fb.isReady());
}
