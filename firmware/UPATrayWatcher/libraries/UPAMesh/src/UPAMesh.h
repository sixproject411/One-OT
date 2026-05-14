#pragma once

#include <Arduino.h>
#include <list>
#include <painlessMesh.h>

enum UPAMeshRole {
  UPA_MESH_BRIDGE,
  UPA_MESH_NODE,
  UPA_MESH_REPEATER,
};

typedef void (*UPAMeshReceiveCallback)(uint32_t from, const String& msg);
typedef void (*UPAMeshConnectionCallback)(uint32_t nodeId);
typedef void (*UPAMeshChangedConnectionsCallback)();
typedef void (*UPAMeshDelayCallback)(uint32_t nodeId, int32_t delayUs);
typedef void (*UPAMeshTimeAdjustedCallback)(int32_t offset);

class UPAMesh {
public:
  UPAMesh();

  void setStationConfig(const char* ssid, const char* password);
  void setAnnounceInterval(unsigned long intervalMs);
  void setAnnounceMessage(const String& msg);
  void setDebugMsgTypes(uint16_t types);
  void setHostname(const char* hostname);

  void begin(UPAMeshRole role, const char* prefix, const char* password,
             uint16_t port = 5555, uint8_t channel = 1,
             uint8_t hidden = 0);
  void loop();

  bool sendToBridge(const String& msg);
  bool sendBroadcast(const String& msg);
  bool sendSingle(uint32_t target, const String& msg);

  void onReceive(UPAMeshReceiveCallback callback);
  void onNewConnection(UPAMeshConnectionCallback callback);
  void onDroppedConnection(UPAMeshConnectionCallback callback);
  void onChangedConnections(UPAMeshChangedConnectionsCallback callback);
  void onNodeDelayReceived(UPAMeshDelayCallback callback);
  void onNodeTimeAdjusted(UPAMeshTimeAdjustedCallback callback);

  UPAMeshRole getRole() const;
  bool isBridgeConnected();
  uint32_t getBridgeNodeId() const;
  uint32_t getNodeId();
  std::list<uint32_t> getNodeList(bool includeSelf = false);
  bool isConnected(uint32_t nodeId);
  uint32_t getNodeTime();
  bool startDelayMeas(uint32_t nodeId);

  painlessMesh& getMesh();

private:
  void handleReceive(uint32_t from, String& msg);
  void handleNewConnection(uint32_t nodeId);
  void handleDroppedConnection(uint32_t nodeId);
  void handleChangedConnections();
  void loopBridgeAnnounce();

  painlessMesh mesh;
  UPAMeshRole role;
  bool started;
  bool hasStationConfig;
  String stationSsid;
  String stationPassword;
  String announceMessage;
  unsigned long announceIntervalMs;
  unsigned long lastAnnounceAt;
  uint32_t bridgeNodeId;
  UPAMeshReceiveCallback receiveCallback;
  UPAMeshConnectionCallback newConnectionCallback;
  UPAMeshConnectionCallback droppedConnectionCallback;
  UPAMeshChangedConnectionsCallback changedConnectionsCallback;
  UPAMeshDelayCallback nodeDelayCallback;
  UPAMeshTimeAdjustedCallback timeAdjustedCallback;
};
