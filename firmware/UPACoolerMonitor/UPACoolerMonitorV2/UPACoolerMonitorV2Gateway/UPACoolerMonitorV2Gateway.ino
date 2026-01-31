#include <ArduinoJson.h>
#include <painlessMesh.h>

#define SERIAL_BAUD 115200
#define MESH_PREFIX "UPA-MESH"
#define MESH_PASSWORD "upa12345"
#define MESH_PORT 5555
#define MESH_CHANNEL 6

Scheduler userScheduler;
painlessMesh mesh;

void sendAnnounce();
void receivedCallback(uint32_t from, String &msg);
void newConnectionCallback(uint32_t nodeId);
void changedConnectionCallback();
void handleSerial();
void handleSerialCommand(const String &line);
void sendControl(const String &deviceId, int pulseMs, int feedbackMode, int feedbackThreshold, int state);

Task taskAnnounce(TASK_SECOND * 5, TASK_FOREVER, &sendAnnounce);

void sendAnnounce() {
  StaticJsonDocument<256> doc;
  doc["type"] = "hello";
  doc["role"] = "gateway";
  doc["nodeId"] = mesh.getNodeId();
  doc["ts"] = millis();
  String payload;
  serializeJson(doc, payload);
  mesh.sendBroadcast(payload);
}

void receivedCallback(uint32_t from, String &msg) {
  StaticJsonDocument<512> doc;
  DeserializationError err = deserializeJson(doc, msg);
  if (err) {
    Serial.print("RX parse error from ");
    Serial.print(from);
    Serial.print(": ");
    Serial.println(err.c_str());
    return;
  }

  const char *type = doc["type"] | "";
  if (strcmp(type, "status") == 0) {
    const char *deviceId = doc["deviceId"] | "";
    const char *ledState = doc["ledState"] | "";
    unsigned long timestamp = doc["timestamp"] | 0UL;
    Serial.print("STATUS ");
    Serial.print(deviceId);
    Serial.print(" state=");
    Serial.print(ledState);
    Serial.print(" ts=");
    Serial.print(timestamp);
    Serial.print(" from=");
    Serial.println(from);
    return;
  }

  if (strcmp(type, "ack") == 0) {
    const char *deviceId = doc["deviceId"] | "";
    int state = doc["state"] | 0;
    Serial.print("ACK ");
    Serial.print(deviceId);
    Serial.print(" state=");
    Serial.print(state);
    Serial.print(" from=");
    Serial.println(from);
    return;
  }

  if (strcmp(type, "hello") == 0) {
    const char *role = doc["role"] | "";
    Serial.print("HELLO role=");
    Serial.print(role);
    Serial.print(" from=");
    Serial.println(from);
  }
}

void newConnectionCallback(uint32_t nodeId) {
  Serial.print("Mesh join: ");
  Serial.println(nodeId);
}

void changedConnectionCallback() {
  Serial.println("Mesh connections changed");
}

void handleSerialCommand(const String &line) {
  if (line.length() == 0) {
    return;
  }

  if (line.equalsIgnoreCase("NODES")) {
    SimpleList<uint32_t> nodes = mesh.getNodeList();
    Serial.print("Nodes: ");
    Serial.println(nodes.size());
    for (auto &&node : nodes) {
      Serial.println(node);
    }
    return;
  }

  if (line.startsWith("PULSE ")) {
    int firstSpace = line.indexOf(' ');
    int secondSpace = line.indexOf(' ', firstSpace + 1);
    if (secondSpace < 0) {
      Serial.println("PULSE <deviceId> <ms>");
      return;
    }
    String deviceId = line.substring(firstSpace + 1, secondSpace);
    int pulseMs = line.substring(secondSpace + 1).toInt();
    sendControl(deviceId, pulseMs, -1, -1, 1);
    return;
  }

  if (line.startsWith("CONTROL ")) {
    int firstSpace = line.indexOf(' ');
    int secondSpace = line.indexOf(' ', firstSpace + 1);
    if (secondSpace < 0) {
      Serial.println("CONTROL <deviceId> <state>");
      return;
    }
    String deviceId = line.substring(firstSpace + 1, secondSpace);
    int state = line.substring(secondSpace + 1).toInt();
    sendControl(deviceId, -1, -1, -1, state);
    return;
  }

  Serial.println("Commands: NODES | PULSE <deviceId> <ms> | CONTROL <deviceId> <state>");
}

void handleSerial() {
  if (!Serial.available()) {
    return;
  }

  String line = Serial.readStringUntil('\n');
  line.trim();
  handleSerialCommand(line);
}

void sendControl(const String &deviceId, int pulseMs, int feedbackMode, int feedbackThreshold, int state) {
  StaticJsonDocument<256> doc;
  doc["type"] = "control";
  doc["deviceId"] = deviceId;
  doc["state"] = state;
  if (pulseMs > 0) {
    doc["pulseMs"] = pulseMs;
  }
  if (feedbackMode == 0 || feedbackMode == 1) {
    doc["feedbackMode"] = feedbackMode;
  }
  if (feedbackThreshold > 0) {
    doc["feedbackThreshold"] = feedbackThreshold;
  }
  doc["ts"] = millis();
  String payload;
  serializeJson(doc, payload);
  mesh.sendBroadcast(payload);
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  Serial.setTimeout(20);

  mesh.setDebugMsgTypes(ERROR | STARTUP);
  mesh.init(MESH_PREFIX, MESH_PASSWORD, &userScheduler, MESH_PORT, WIFI_AP_STA, MESH_CHANNEL);
  mesh.onReceive(&receivedCallback);
  mesh.onNewConnection(&newConnectionCallback);
  mesh.onChangedConnections(&changedConnectionCallback);
  mesh.setRoot(true);
  mesh.setContainsRoot(true);

  userScheduler.addTask(taskAnnounce);
  taskAnnounce.enable();
}

void loop() {
  mesh.update();
  handleSerial();
}
