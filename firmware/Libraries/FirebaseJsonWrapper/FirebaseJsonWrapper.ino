#include <WiFiConnectionManager.h>
#include <FirebaseJsonWrapper.h>
#include <WiFiClientSecure.h>

// ==========================================
// CONFIGURATION
// ==========================================
// Your WiFi is managed by WiFiConnectionManager (AP: Device-Setup)

// Firebase Config
#define API_KEY "YOUR_API_KEY"
#define USER_EMAIL "user@example.com"
#define USER_PASSWORD "secret123"
#define PROJECT_ID "your-project-id"
#define DATABASE_URL "https://your-project-id-default-rtdb.firebaseio.com/" // Optional

// ==========================================
// GLOBAL OBJECTS
// ==========================================
WiFiConnectionManager wifiManager;
WiFiClientSecure ssl_client;
AsyncClient aClient(ssl_client, getNetwork(ssl_client));
FirebaseJson fb;

// Flags to control test flow
bool isFirebaseReady = false;
unsigned long lastRun = 0;

void setup() {
  Serial.begin(115200);
  Serial.println("\n\n=== FirebaseJsonWrapper Example ===\n");

  // 1. Configure WiFi Manager
  WiFiConnectionManager::Config config;
  config.apName = "Device-Setup";
  config.internetCheckIntervalMs = 10000;
  
  // 2. Setup Callbacks
  wifiManager.onWiFiConnect([]() {
    Serial.println("EVENT: WiFi Connected");
  });

  wifiManager.onInternetAvailable([]() {
    Serial.println("EVENT: Internet Available! Starting Firebase...");
    
    // CRITICAL: Sync Time for Firebase Auth
    configTime(0, 0, "pool.ntp.org");
    
    // Initialize Firebase Wrapper (Handles Auth automatically)
    // begin(client, apiKey, email, password, projectId, dbUrl)
    fb.begin(aClient, API_KEY, USER_EMAIL, USER_PASSWORD, PROJECT_ID, DATABASE_URL);
    
    isFirebaseReady = true;
  });

  // 3. Start WiFi Manager
  wifiManager.begin(config);
  Serial.println("System Started. Waiting for Internet...");
}

void loop() {
  // 1. Maintain WiFi State
  wifiManager.loop();

  // 2. Maintain Firebase Auth (Must be called frequently)
  if (isFirebaseReady) {
    fb.loop();
  }

  // 3. Handle Serial Commands for Testing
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

// ==========================================
// TEST FUNCTIONS
// ==========================================

void runRTDBTest() {
  if (!fb.isReady()) { Serial.println("Error: Firebase not ready"); return; }
  Serial.println("--- Starting RTDB Test ---");

  // 1. Write Data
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

  // 2. Read Data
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
  if (!fb.isReady()) { Serial.println("Error: Firebase not ready"); return; }
  Serial.println("--- Starting Firestore Test ---");

  // 1. Create Document with Special Types
  JsonDocument doc;
  doc["name"] = "Wrapper Test";
  doc["active"] = true;
  doc["config"]["threshold"] = 80;
  
  // GeoPoint Convention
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

  // 2. Patch Document (Partial Update)
  // Only updates 'status' and 'config.mode', preserving other fields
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

  // 3. Read and Flatten
  Serial.println("Reading Document...");
  fb.firestore().getDocument("tests/wrapper_test_1", [](AsyncResult& aResult) {
    JsonDocument readDoc;
    // Helper to parse Firestore JSON -> Simple JSON
    FirestoreToJson::parseResponse(aResult.payload(), readDoc);
    
    if (!readDoc.isNull()) {
      Serial.print("Firestore Read Flattened: ");
      serializeJson(readDoc, Serial);
      Serial.println();
      
      // Access Metadata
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
