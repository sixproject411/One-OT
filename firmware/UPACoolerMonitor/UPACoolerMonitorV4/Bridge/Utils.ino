String getDeviceBasePath(const String &deviceId) {
  return String("/projects/UPACoolerMonitor/devices/") + deviceId;
}

String getDeviceStatusPath(const String &deviceId) {
  return getDeviceBasePath(deviceId) + "/status";
}

String getDeviceInfoPath(const String &deviceId) {
  return getDeviceBasePath(deviceId) + "/info";
}

String getDeviceControlPath(const String &deviceId) {
  return getDeviceBasePath(deviceId) + "/control";
}

String getDeviceControlStatePath(const String &deviceId) {
  return getDeviceControlPath(deviceId) + "/state";
}

String getDeviceControlAckedAtPath(const String &deviceId) {
  return getDeviceControlPath(deviceId) + "/lastAckedAt";
}

DeviceEntry *getDeviceById(const String &deviceId) {
  for (size_t i = 0; i < deviceCount; ++i) {
    if (devices[i].active && devices[i].deviceId == deviceId) {
      return &devices[i];
    }
  }
  return nullptr;
}

DeviceEntry *createDevice(const String &deviceId, uint32_t nodeId) {
  if (deviceCount >= MAX_DEVICES) {
    return nullptr;
  }
  DeviceEntry &entry = devices[deviceCount++];
  entry.active = true;
  entry.deviceId = deviceId;
  entry.nodeId = nodeId;
  entry.name = "";
  entry.location = "";
  entry.firmware = "";
  entry.infoSent = false;
  entry.lastStatusUploadMs = 0;
  entry.lastControlPollMs = 0;
  entry.lastControlState = 0;
  entry.lastControlTriggerMs = 0;
  entry.lastLedState = "";
  entry.lastRequestedAt = 0;
  entry.pendingMsgId = "";
  entry.pendingPayload = "";
  entry.pendingSentMs = 0;
  entry.pendingRetryCount = 0;
  entry.pendingActive = false;
  return &entry;
}

DeviceEntry *getOrCreateDevice(const String &deviceId, uint32_t nodeId) {
  DeviceEntry *entry = getDeviceById(deviceId);
  if (entry) {
    entry->nodeId = nodeId;
    return entry;
  }
  return createDevice(deviceId, nodeId);
}

bool getJsonString(FirebaseJson &json, const String &path, String &out) {
  FirebaseJsonData data;
  if (json.get(data, path) && data.success) {
    out = data.to<String>();
    return true;
  }
  return false;
}

bool getJsonInt(FirebaseJson &json, const String &path, int &out) {
  FirebaseJsonData data;
  if (json.get(data, path) && data.success) {
    out = data.to<int>();
    return true;
  }
  return false;
}

bool getJsonInt64(FirebaseJson &json, const String &path, int64_t &out) {
  FirebaseJsonData data;
  if (json.get(data, path) && data.success) {
    out = data.to<int64_t>();
    return true;
  }
  return false;
}

String getTimestampString(uint64_t sec, uint32_t nano) {
  if (sec > 0x3afff4417f) {
    sec = 0x3afff4417f;
  }

  if (nano > 0x3b9ac9ff) {
    nano = 0x3b9ac9ff;
  }

  time_t now;
  struct tm ts;
  char buf[80];
  now = sec;
  ts = *localtime(&now);

  String format = "%Y-%m-%dT%H:%M:%S";

  if (nano > 0) {
    String fraction = String(double(nano) / 1000000000.0f, 9);
    fraction.remove(0, 1);
    format += fraction;
  }
  format += "Z";

  strftime(buf, sizeof(buf), format.c_str(), &ts);
  return buf;
}

void ensureTimeReady() {
  if (timeReady) {
    return;
  }
  uint32_t ts = get_ntp_time();
  if (ts > 0) {
    timeReady = true;
  }
}

String getFirestoreTimestamp() {
  time_t now = time(nullptr);
  if (now < 100000) {
    ensureTimeReady();
    now = time(nullptr);
  }
  return getTimestampString(static_cast<uint64_t>(now), 0);
}

uint64_t getEpochMillis() {
  time_t now = time(nullptr);
  if (now < 100000) {
    ensureTimeReady();
    now = time(nullptr);
    if (now < 100000) {
      return millis();
    }
  }
  return static_cast<uint64_t>(now) * 1000 + (millis() % 1000);
}

String createRequestId() {
  return String(millis()) + "-" + String(random(0xffff), HEX);
}
