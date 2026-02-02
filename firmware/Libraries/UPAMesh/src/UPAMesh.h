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

  UPAMesh(Role role, const char *deviceId, const char *prefix, const char *password, uint16_t port, uint8_t channel);

  void begin();
  void loop();

  void onReceive(const std::function<void(MsgType type, uint32_t from, const JsonDocument &doc)> &cb);
  bool setPeriodic(MsgType type, uint32_t intervalMs);
  bool setPeriodicData(MsgType type, const JsonDocument &data);
  bool enablePeriodic(MsgType type, bool enabled);
  bool sendNow(uint32_t to, MsgType type, const JsonDocument &data);
  bool broadcastNow(MsgType type, const JsonDocument &data);

  uint32_t nodeId() const;
  const char *deviceId() const;
  Role role() const;

private:
  static constexpr size_t kDataCapacity = 1024;
  static constexpr size_t kEnvelopeExtra = 256;
  static constexpr size_t kMsgTypeCount = 5;

  Role _role;
  const char *_deviceId;
  const char *_prefix;
  const char *_password;
  uint16_t _port;
  uint8_t _channel;

  Scheduler _scheduler;
  painlessMesh _mesh;
  DynamicJsonDocument _periodicData[kMsgTypeCount];
  uint32_t _periodicInterval[kMsgTypeCount];
  uint32_t _periodicLastMs[kMsgTypeCount];
  bool _periodicEnabled[kMsgTypeCount];
  bool _periodicHasData[kMsgTypeCount];
  DynamicJsonDocument _outDoc;

  std::function<void(MsgType type, uint32_t from, const JsonDocument &doc)> _receiveCb;

  void initMesh();
  void handleReceive(uint32_t from, String &msg);
  void buildEnvelope(MsgType type, const JsonDocument &data, JsonDocument &out);
  const char *roleLabel() const;
  static const char *typeLabel(MsgType type);
  static MsgType parseType(const char *type);
  static int8_t typeIndex(MsgType type);
  static MsgType indexType(size_t index);
};
