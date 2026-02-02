#pragma once

#include <Arduino.h>
#include <ArduinoJson.h>
#include <TaskScheduler.h>
#include <functional>
#include <painlessMesh.h>

class UPAMesh {
public:
  enum class Role : uint8_t { Node, Gateway, Repeater };
  enum class MsgType : uint8_t { Status, Control, Hello, Ack, Event, Unknown };

  UPAMesh(Role role, const char *deviceId, const char *prefix, const char *password, uint16_t port, uint8_t channel, uint32_t intervalMs);

  void begin();
  void loop();

  void onReceive(const std::function<void(const JsonDocument &)> &cb);
  static bool isType(const JsonDocument &doc, MsgType expected);
  static MsgType getType(const JsonDocument &doc);
  bool setData(const JsonDocument &data, MsgType type);
  bool send(uint32_t to);
  bool broadcast();

  uint32_t nodeId() const;
  const char *deviceId() const;
  Role role() const;

private:
  static constexpr size_t kDataCapacity = 1024;
  static constexpr size_t kEnvelopeExtra = 256;

  Role _role;
  const char *_deviceId;
  const char *_prefix;
  const char *_password;
  uint16_t _port;
  uint8_t _channel;
  uint32_t _intervalMs;
  uint32_t _lastSendMs;
  bool _hasData;
  MsgType _dataType;

  Scheduler _scheduler;
  painlessMesh _mesh;
  DynamicJsonDocument _dataDoc;
  DynamicJsonDocument _outDoc;

  std::function<void(const JsonDocument &)> _receiveCb;

  void initMesh();
  void handleReceive(uint32_t from, String &msg);
  void buildEnvelope(MsgType type, const JsonDocument &data, JsonDocument &out);
  const char *roleLabel() const;
  static const char *typeLabel(MsgType type);
  static MsgType parseType(const char *type);
};
