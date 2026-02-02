#pragma once

#include <Arduino.h>
#include <ArduinoJson.h>
#include <TaskScheduler.h>
#include <functional>
#include <painlessMesh.h>

class UPAMesh {
public:
  enum class Role : uint8_t { Node, Gateway, Bridge };

  UPAMesh(Role role, const char *deviceId, const char *prefix, const char *password, uint16_t port, uint8_t channel);

  void setBridgeCredentials(const char *ssid, const char *password);
  void begin();
  void loop();

  void onReceive(const std::function<void(const JsonDocument &)> &cb);
  void onNewConnection(const std::function<void(uint32_t)> &cb);
  void onChangedConnections(const std::function<void()> &cb);
  void onDroppedConnection(const std::function<void(uint32_t)> &cb);

  void send(uint32_t to, const JsonDocument &data, const char *type);
  void broadcast(const JsonDocument &data, const char *type);
  void announce();

  uint32_t nodeId() const;
  const char *deviceId() const;
  Role role() const;
  Scheduler &scheduler();

private:
  Role _role;
  const char *_deviceId;
  const char *_prefix;
  const char *_password;
  uint16_t _port;
  uint8_t _channel;
  const char *_bridgeSsid;
  const char *_bridgePass;

  Scheduler _scheduler;
  painlessMesh _mesh;

  std::function<void(const JsonDocument &)> _receiveCb;
  std::function<void(uint32_t)> _newConnectionCb;
  std::function<void()> _changedConnectionCb;
  std::function<void(uint32_t)> _droppedConnectionCb;

  void initMesh();
  void handleReceive(uint32_t from, String &msg);
  void buildEnvelope(const char *type, const JsonDocument &data, JsonDocument &out);
  const char *roleLabel() const;
};
