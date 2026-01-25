#define ENABLE_USER_AUTH
#define ENABLE_FIRESTORE
#define ENABLE_DATABASE

#include <FirebaseClient.h>

#include "ExampleFunctions.h"

// #define WIFI_SSID "S22 milik iwan"
// #define WIFI_PASSWORD "11111111"
#define WIFI_SSID "TIMEOSPACE"
#define WIFI_PASSWORD "1234Saja"

#define API_KEY "AIzaSyA-zsipOueOfIc1coU6gW380EN_hgetYxg"
#define USER_EMAIL "admin@gmail.com"
#define USER_PASSWORD "admin123"
#define FIREBASE_PROJECT_ID "ot-energymonitoring"
#define DATABASE_URL "https://ot-energymonitoring-default-rtdb.firebaseio.com/"

#define DEVICE_ID "device-2"
#define DEVICE_NAME "ESP32 Test Device"
#define DEVICE_LOCATION "Test Location"

#define ELECTRICITY_RATE 1500.0f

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

unsigned long lastRealtimeSendTime = 0;
unsigned long lastFirestoreSendTime = 0;
unsigned long lastCommandCheckTime = 0;
const unsigned long REALTIME_INTERVAL = 3000;
const unsigned long FIRESTORE_INTERVAL = 60000;
const unsigned long COMMAND_CHECK_INTERVAL = 5000;
int testCounter = 0;

#define VOLTAGE_MIN 210.0
#define VOLTAGE_MAX 250.0
#define CURRENT_MIN 0.0
#define CURRENT_MAX 15.0
#define POWER_MIN 0.0
#define POWER_MAX 3000.0
#define ENERGY_MIN 0.0
#define ENERGY_MAX 1000.0
#define FREQUENCY_MIN 49.5
#define FREQUENCY_MAX 50.5
#define POWER_FACTOR_MIN 0.1
#define POWER_FACTOR_MAX 1.0

float generateRandomFloat(float min, float max) {
  return min + (max - min) * (random(1000) / 1000.0);
}

void setup() {
  Serial.begin(115200);
  randomSeed(analogRead(0));

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) {
    Serial.print(".");
    delay(300);
  }
  Serial.println();
  Serial.print("Connected with IP: ");
  Serial.println(WiFi.localIP());

  configTime(7 * 3600, 0, "pool.ntp.org");

  Firebase.printf("Firebase Client v%s\n", FIREBASE_CLIENT_VERSION);

  set_ssl_client_insecure_and_buffer(ssl_client);

  Serial.println("Initializing Firebase app...");
  initializeApp(aClient, app, getAuth(user_auth), auth_debug_print, "authTask");

  app.getApp<Firestore::Documents>(Docs);
  app.getApp<RealtimeDatabase>(Database);

  Database.url(DATABASE_URL);

  Serial.println("=== Firebase Random Data Test ===");
  Serial.println("Device ID: " + String(DEVICE_ID));
  Serial.println("Realtime Database interval: 15 seconds");
  Serial.println("Firestore interval: 60 seconds (1 minute)");
  Serial.println("Sending random energy readings to test Firebase connection");
  Serial.println();
}

void loop() {
  app.loop();

  unsigned long currentTime = millis();

  if (app.ready() && (currentTime - lastRealtimeSendTime >= REALTIME_INTERVAL)) {
    lastRealtimeSendTime = currentTime;
    testCounter++;

    float voltage = generateRandomFloat(VOLTAGE_MIN, VOLTAGE_MAX);
    float current = generateRandomFloat(CURRENT_MIN, CURRENT_MAX);
    float power = generateRandomFloat(POWER_MIN, POWER_MAX);
    float energy = generateRandomFloat(ENERGY_MIN, ENERGY_MAX);
    float frequency = generateRandomFloat(FREQUENCY_MIN, FREQUENCY_MAX);
    float powerFactor = generateRandomFloat(POWER_FACTOR_MIN, POWER_FACTOR_MAX);

    float cost = energy * ELECTRICITY_RATE;

    sendRandomReadingToRealtimeDatabase(voltage, current, power, energy, frequency, powerFactor, cost);

    Serial.println("=== Test Reading #" + String(testCounter) + " (15s RTDB) ===");
    Serial.printf("Voltage: %.2f V\n", voltage);
    Serial.printf("Current: %.2f A\n", current);
    Serial.printf("Power: %.2f W\n", power);
    Serial.printf("Energy: %.3f kWh\n", energy);
    Serial.printf("Frequency: %.1f Hz\n", frequency);
    Serial.printf("Power Factor: %.2f\n", powerFactor);
    Serial.printf("Cost: %.0f IDR\n", cost);
    Serial.println("Data sent to Realtime Database...");
    Serial.println();
  }

  if (app.ready() && (currentTime - lastFirestoreSendTime >= FIRESTORE_INTERVAL)) {
    lastFirestoreSendTime = currentTime;

    float voltage = generateRandomFloat(VOLTAGE_MIN, VOLTAGE_MAX);
    float current = generateRandomFloat(CURRENT_MIN, CURRENT_MAX);
    float power = generateRandomFloat(POWER_MIN, POWER_MAX);
    float energy = generateRandomFloat(ENERGY_MIN, ENERGY_MAX);
    float frequency = generateRandomFloat(FREQUENCY_MIN, FREQUENCY_MAX);
    float powerFactor = generateRandomFloat(POWER_FACTOR_MIN, POWER_FACTOR_MAX);

    float cost = energy * ELECTRICITY_RATE;

    sendRandomReadingToFirestore(voltage, current, power, energy, frequency, powerFactor, cost);

    Serial.println("=== Test Reading #" + String(testCounter) + " (60s Firestore) ===");
    Serial.printf("Voltage: %.2f V\n", voltage);
    Serial.printf("Current: %.2f A\n", current);
    Serial.printf("Power: %.2f W\n", power);
    Serial.printf("Energy: %.3f kWh\n", energy);
    Serial.printf("Frequency: %.1f Hz\n", frequency);
    Serial.printf("Power Factor: %.2f\n", powerFactor);
    Serial.printf("Cost: %.0f IDR\n", cost);
    Serial.println("Data sent to Firestore...");
    Serial.println();
  }

  checkForResetCommand();

  processFirebaseResult(firestoreResult);
  processDatabaseResult(databaseResult);
  processCommandResult(commandResult);
}

void sendRandomReadingToRealtimeDatabase(float voltage, float current, float power,
                                         float energy, float frequency, float powerFactor, float cost) {
  time_t now;
  time(&now);
  char timestampStr[25];
  strftime(timestampStr, sizeof(timestampStr), "%Y-%m-%dT%H:%M:%SZ", gmtime(&now));

  String dbPath = "/devices/" + String(DEVICE_ID) + "/latest";

  object_t json, obj1, obj2, obj3, obj4, obj5, obj6, obj7, obj8, obj9, obj10, obj11, obj12;
  JsonWriter writer;

  writer.create(obj1, "deviceId", String(DEVICE_ID));
  writer.create(obj2, "timestamp", String(timestampStr));
  writer.create(obj3, "voltage", number_t(voltage, 2));
  writer.create(obj4, "current", number_t(current, 2));
  writer.create(obj5, "power", number_t(power, 2));
  writer.create(obj6, "energy", number_t(energy, 3));
  writer.create(obj7, "frequency", number_t(frequency, 1));
  writer.create(obj8, "powerFactor", number_t(powerFactor, 2));
  writer.create(obj9, "cost", number_t(cost, 0));
  writer.create(obj10, "location", String(DEVICE_LOCATION));
  writer.create(obj11, "deviceName", String(DEVICE_NAME));
  writer.create(obj12, "createdAt", String(timestampStr));

  writer.join(json, 12, obj1, obj2, obj3, obj4, obj5, obj6, obj7, obj8, obj9, obj10, obj11, obj12);

  Database.set<object_t>(aClient, dbPath, json, databaseResult);
}

void sendRandomReadingToFirestore(float voltage, float current, float power,
                                  float energy, float frequency, float powerFactor, float cost) {
  time_t now;
  time(&now);
  char timestampStr[25];
  strftime(timestampStr, sizeof(timestampStr), "%Y-%m-%dT%H:%M:%SZ", gmtime(&now));

  String documentPath = "energy_readings";

  Document<Values::Value> doc("deviceId", Values::Value(Values::StringValue(DEVICE_ID)));
  doc.add("timestamp", Values::Value(Values::TimestampValue(timestampStr)));
  doc.add("voltage", Values::Value(Values::DoubleValue(number_t(voltage, 2))));
  doc.add("current", Values::Value(Values::DoubleValue(number_t(current, 2))));
  doc.add("power", Values::Value(Values::DoubleValue(number_t(power, 2))));
  doc.add("energy", Values::Value(Values::DoubleValue(number_t(energy, 3))));
  doc.add("frequency", Values::Value(Values::DoubleValue(number_t(frequency, 1))));
  doc.add("powerFactor", Values::Value(Values::DoubleValue(number_t(powerFactor, 2))));
  doc.add("cost", Values::Value(Values::DoubleValue(number_t(cost, 0))));
  doc.add("location", Values::Value(Values::StringValue(DEVICE_LOCATION)));
  doc.add("deviceName", Values::Value(Values::StringValue(DEVICE_NAME)));
  doc.add("createdAt", Values::Value(Values::TimestampValue(timestampStr)));

  Docs.createDocument(aClient, Firestore::Parent(FIREBASE_PROJECT_ID),
                      documentPath, DocumentMask(), doc, firestoreResult);
}

void checkForResetCommand() {
  if (millis() - lastCommandCheckTime >= COMMAND_CHECK_INTERVAL) {
    lastCommandCheckTime = millis();

    String commandPath = "/devices/" + String(DEVICE_ID) + "/commands/reset_energy";

    Database.get(aClient, commandPath, commandResult);
  }
}

void processCommandResult(AsyncResult& aResult) {
  if (!aResult.isResult()) return;

  if (aResult.available()) {
    String commandValue = aResult.to<RealtimeDatabaseResult>().to<String>();

    if (commandValue == "1") {
      Serial.println("=== Reset Energy Command Received (Test Mode) ===");

      Serial.println("✅ Energy counter reset simulated!");
      Serial.println("Note: This is test firmware - no actual sensor to reset");

      String commandPath = "/devices/" + String(DEVICE_ID) + "/commands/reset_energy";
      Database.set(aClient, commandPath, 0, commandResult);

      Serial.println("Command cleared from database");
    }
  }

  if (aResult.isError()) {
    if (aResult.error().code() != 404) {
      Firebase.printf("Command check error: %s\n", aResult.error().message().c_str());
    }
  }
}

void processFirebaseResult(AsyncResult& aResult) {
  static bool firestoreSuccessPrinted = false;

  if (!aResult.isResult()) return;

  if (aResult.isEvent()) {
    Firebase.printf("Event task: %s, msg: %s, code: %d\n",
                    aResult.uid().c_str(), aResult.eventLog().message().c_str(),
                    aResult.eventLog().code());
  }

  if (aResult.isDebug()) {
    Firebase.printf("Debug task: %s, msg: %s\n",
                    aResult.uid().c_str(), aResult.debug().c_str());
  }

  if (aResult.isError()) {
    Firebase.printf("❌ Firestore Error: %s\n", aResult.error().message().c_str());
    Serial.println("Tips:");
    Serial.println("- Pastikan WiFi credentials benar");
    Serial.println("- Pastikan Firebase API key dan credentials benar");
    Serial.println("- Pastikan device ID terdaftar di Device Manager web app");
    Serial.println("- Pastikan Firestore security rules mengizinkan write");
  }

  if (aResult.available()) {
    if (!firestoreSuccessPrinted) {
      Serial.println("✅ Data successfully sent to Firestore!");
      Serial.println("Cek dashboard web app untuk melihat data.");
      firestoreSuccessPrinted = true;
    }
  }
}

void processDatabaseResult(AsyncResult& aResult) {
  static bool databaseSuccessPrinted = false;

  if (!aResult.isResult()) return;

  if (aResult.isEvent()) {
    Firebase.printf("Event task: %s, msg: %s, code: %d\n",
                    aResult.uid().c_str(), aResult.eventLog().message().c_str(),
                    aResult.eventLog().code());
  }

  if (aResult.isDebug()) {
    Firebase.printf("Debug task: %s, msg: %s\n",
                    aResult.uid().c_str(), aResult.debug().c_str());
  }

  if (aResult.isError()) {
    Firebase.printf("❌ Realtime Database Error: %s\n", aResult.error().message().c_str());
    Serial.println("Tips:");
    Serial.println("- Pastikan WiFi credentials benar");
    Serial.println("- Pastikan Firebase API key dan credentials benar");
    Serial.println("- Pastikan Realtime Database security rules mengizinkan write");
  }

  if (aResult.available()) {
    if (!databaseSuccessPrinted) {
      Serial.println("✅ Data successfully sent to Realtime Database!");
      databaseSuccessPrinted = true;
    }
  }
}