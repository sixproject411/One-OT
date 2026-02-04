#include "UPAMesh.h"

#if defined(ESP32)
#include <WiFi.h>
#endif

const char* UPAMesh::typeLabel(MsgType type) {
  switch (type) {
    case MsgType::Status: return "status";
    case MsgType::Control: return "control";
    case MsgType::Hello: return "hello";
    case MsgType::Ack: return "ack";
    case MsgType::Event: return "event";
    case MsgType::Ping: return "ping";
    case MsgType::Pong: return "pong";
    default: return "unknown";
  }
}

MsgType UPAMesh::parseType(const char* type) {
  if (!type || type[0] == '\0') {
    return MsgType::Unknown;
  }
  if (strcmp(type, "status") == 0) return MsgType::Status;
  if (strcmp(type, "control") == 0) return MsgType::Control;
  if (strcmp(type, "hello") == 0) return MsgType::Hello;
  if (strcmp(type, "ack") == 0) return MsgType::Ack;
  if (strcmp(type, "event") == 0) return MsgType::Event;
  if (strcmp(type, "ping") == 0) return MsgType::Ping;
  if (strcmp(type, "pong") == 0) return MsgType::Pong;
  return MsgType::Unknown;
}

Role UPAMesh::parseRole(const char* role) {
  if (!role || role[0] == '\0') {
    return Role::Node;
  }
  if (strcmp(role, "gateway") == 0) return Role::Gateway;
  if (strcmp(role, "repeater") == 0) return Role::Repeater;
  return Role::Node;
}

int8_t UPAMesh::typeIndex(MsgType type) {
  switch (type) {
    case MsgType::Status: return 0;
    case MsgType::Control: return 1;
    case MsgType::Hello: return 2;
    case MsgType::Ack: return 3;
    case MsgType::Event: return 4;
    case MsgType::Ping: return 5;
    case MsgType::Pong: return 6;
    default: return -1;
  }
}

MsgType UPAMesh::indexType(size_t index) {
  switch (index) {
    case 0: return MsgType::Status;
    case 1: return MsgType::Control;
    case 2: return MsgType::Hello;
    case 3: return MsgType::Ack;
    case 4: return MsgType::Event;
    case 5: return MsgType::Ping;
    case 6: return MsgType::Pong;
    default: return MsgType::Unknown;
  }
}

const char* UPAMesh::roleLabel() const {
  switch (_role) {
    case Role::Node: return "node";
    case Role::Gateway: return "gateway";
    case Role::Repeater: return "repeater";
    default: return "node";
  }
}

uint8_t UPAMesh::findBestChannelForSSID(const char* ssid, uint8_t fallbackChannel) {
#if defined(ESP32)
  if (!ssid || ssid[0] == '\0') {
    return fallbackChannel;
  }

  WiFi.mode(WIFI_STA);
  WiFi.disconnect(true);
  delay(50);

  int16_t n = WiFi.scanNetworks(false, true);
  int bestRssi = -1000;
  uint8_t bestChannel = 0;
  String target(ssid);

  for (int16_t i = 0; i < n; ++i) {
    if (WiFi.SSID(i) != target) {
      continue;
    }
    int rssi = WiFi.RSSI(i);
    if (rssi > bestRssi) {
      bestRssi = rssi;
      bestChannel = WiFi.channel(i);
    }
  }
  WiFi.scanDelete();

  return bestChannel == 0 ? fallbackChannel : bestChannel;
#else
  (void)ssid;
  return fallbackChannel;
#endif
}
