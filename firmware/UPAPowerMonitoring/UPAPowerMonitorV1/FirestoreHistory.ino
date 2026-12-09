struct PendingPowerHistory {
  bool valid = false;
  bool inFlight = false;
  unsigned long retryNotBefore = 0;
  String intervalKey;
  PowerReading reading;
};

static PendingPowerHistory pendingPowerHistory[MAX_MODBUS_SLAVES];
static String completedPowerHistoryInterval[MAX_MODBUS_SLAVES];
static constexpr unsigned long POWER_HISTORY_RETRY_BACKOFF_MS = 15000UL;

struct PendingPowerDailyHistory {
  DailyHistoryUploadState state;
  unsigned long retryNotBefore = 0;
  String factoryDate;
  String documentId;
  PowerReading reading;
};

static PendingPowerDailyHistory pendingPowerDailyHistory[MAX_MODBUS_SLAVES];
static String completedPowerDailyHistoryDate[MAX_MODBUS_SLAVES];
static constexpr unsigned long POWER_DAILY_HISTORY_RETRY_BACKOFF_MS = 15000UL;

static void deferPowerHistoryRetry(uint8_t slot) {
  if (slot >= MAX_MODBUS_SLAVES) return;
  pendingPowerHistory[slot].inFlight = false;
  pendingPowerHistory[slot].retryNotBefore = millis() + POWER_HISTORY_RETRY_BACKOFF_MS;
}

static bool isPowerHistoryReadingValid(const PowerReading &reading) {
  return reading.timestamp != 0 && isUsable(reading.energy) && isUsable(reading.power) && isUsable(reading.voltage) && isUsable(reading.current) && isUsable(reading.powerFactor) && isUsable(reading.frequency);
}

static String powerHistoryIntervalKey(uint64_t timestampMs) {
  // 60-minute (hourly) snapshot interval: YYYYMMDD-HH00 UTC
  const time_t intervalTime = static_cast<time_t>((timestampMs / 1000ULL / 3600ULL) * 3600ULL);
  struct tm utc;
  gmtime_r(&intervalTime, &utc);
  char key[32];
  strftime(key, sizeof(key), "%Y%m%d-%H%M", &utc);
  return String(key);
}

static String powerHistoryTimestamp(uint64_t timestampMs) {
  const time_t seconds = static_cast<time_t>(timestampMs / 1000ULL);
  struct tm utc;
  gmtime_r(&seconds, &utc);
  char date[24];
  strftime(date, sizeof(date), "%Y-%m-%dT%H:%M:%S", &utc);
  char timestamp[32];
  snprintf(timestamp, sizeof(timestamp), "%s.%03uZ", date,
           static_cast<unsigned int>(timestampMs % 1000ULL));
  return String(timestamp);
}

static void addPowerHistoryReadingFields(const PowerReading &reading,
                                         const char *factoryDate,
                                         Document<Values::Value> &doc) {
  const RawPowerHistoryPayload payload = makeRawPowerHistoryPayload(
    reading.energy, reading.power, reading.voltage, reading.current,
    reading.powerFactor, reading.frequency,
    reading.energyLwbp, reading.energyWbp);
  doc.add("timestamp", Values::Value(Values::TimestampValue(powerHistoryTimestamp(reading.timestamp))));
  doc.add("energyKwhDelivered", Values::Value(Values::DoubleValue(static_cast<double>(payload.energyKwhDelivered))));
  if (isUsable(payload.energyLwbpKwh)) {
    doc.add("energyLwbpKwh", Values::Value(Values::DoubleValue(static_cast<double>(payload.energyLwbpKwh))));
  }
  if (isUsable(payload.energyWbpKwh)) {
    doc.add("energyWbpKwh", Values::Value(Values::DoubleValue(static_cast<double>(payload.energyWbpKwh))));
  }
  doc.add("activePowerKw", Values::Value(Values::DoubleValue(static_cast<double>(payload.activePowerKw))));
  doc.add("voltageAvg", Values::Value(Values::DoubleValue(static_cast<double>(payload.voltageAvg))));
  doc.add("currentAvg", Values::Value(Values::DoubleValue(static_cast<double>(payload.currentAvg))));
  doc.add("powerFactor", Values::Value(Values::DoubleValue(static_cast<double>(payload.powerFactor))));
  doc.add("frequencyHz", Values::Value(Values::DoubleValue(static_cast<double>(payload.frequencyHz))));
  doc.add("factoryDate", Values::Value(Values::StringValue(factoryDate)));
}

static bool powerHistoryFactoryDate(const PowerReading &reading, char *output, size_t outputSize) {
  const time_t seconds = static_cast<time_t>(reading.timestamp / 1000ULL);
  struct tm local;
  if (localtime_r(&seconds, &local) == nullptr) return false;
  return formatFactoryDate(local.tm_year + 1900, local.tm_mon + 1, local.tm_mday,
                           output, outputSize);
}

static bool buildPowerHistoryDocument(const PowerReading &reading,
                                      Document<Values::Value> &doc) {
  if (!isPowerHistoryReadingValid(reading)) {
    return false;
  }

  char factoryDate[16];
  if (!powerHistoryFactoryDate(reading, factoryDate, sizeof(factoryDate))) return false;
  addPowerHistoryReadingFields(reading, factoryDate, doc);
  return true;
}

static bool buildPowerDailyHistoryDocument(const PowerReading &reading,
                                           const String &factoryDate,
                                           Document<Values::Value> &doc) {
  if (!isPowerHistoryReadingValid(reading)) return false;
  addPowerHistoryReadingFields(reading, factoryDate.c_str(), doc);
  return true;
}

// Parse "<prefix><gen>-<slot>-<key>"
static bool parseHistoryUid(const String &uid, const String &prefix, uint8_t &slotOut, String &keyOut) {
  if (!uid.startsWith(prefix)) return false;
  const String rest = uid.substring(prefix.length());
  const int sep1 = rest.indexOf('-');
  if (sep1 < 0) return false;
  if (rest.substring(0, sep1).toInt() != static_cast<int>(firebaseSessionGeneration)) return false;
  const String afterGen = rest.substring(sep1 + 1);
  const int sep2 = afterGen.indexOf('-');
  if (sep2 < 0) return false;
  const int slotVal = afterGen.substring(0, sep2).toInt();
  if (slotVal < 0 || slotVal >= static_cast<int>(MAX_MODBUS_SLAVES)) return false;
  slotOut = static_cast<uint8_t>(slotVal);
  keyOut = afterGen.substring(sep2 + 1);
  return true;
}

static void powerHistoryResult(AsyncResult &result) {
  if (!result.isResult()) return;

  const String prefix = "powerHistory-";
  const String uid = result.uid();
  if (uid.length() == 0) {
    for (uint8_t s = 0; s < MAX_MODBUS_SLAVES; s++) {
      if (pendingPowerHistory[s].valid && pendingPowerHistory[s].inFlight) deferPowerHistoryRetry(s);
    }
    return;
  }

  uint8_t slot = 0;
  String intervalKey;
  if (!parseHistoryUid(uid, prefix, slot, intervalKey)) return;

  if (!pendingPowerHistory[slot].valid || pendingPowerHistory[slot].intervalKey != intervalKey) {
    return;
  }

  if (!result.isError() && !result.available()) return;
  if (result.isError() && result.error().code() != 409) {
    Serial.printf("Firestore history error [%s]: %s\n",
                  slaveSlots[slot].deviceId, result.error().message().c_str());
    deferPowerHistoryRetry(slot);
    return;
  }

  completedPowerHistoryInterval[slot] = pendingPowerHistory[slot].intervalKey;
  pendingPowerHistory[slot] = PendingPowerHistory();
  Serial.printf("Firestore history saved [%s]: %s\n",
                slaveSlots[slot].deviceId, intervalKey.c_str());
}

static void deferPowerDailyHistoryRetry(uint8_t slot) {
  if (slot >= MAX_MODBUS_SLAVES) return;
  dailyHistoryMarkRetry(pendingPowerDailyHistory[slot].state);
  pendingPowerDailyHistory[slot].retryNotBefore = millis() + POWER_DAILY_HISTORY_RETRY_BACKOFF_MS;
}

static void powerDailyHistoryResult(AsyncResult &result) {
  if (!result.isResult()) return;

  const String prefix = "powerDailyHistory-";
  const String uid = result.uid();
  if (uid.length() == 0) {
    for (uint8_t s = 0; s < MAX_MODBUS_SLAVES; s++) {
      if (pendingPowerDailyHistory[s].state.pending && pendingPowerDailyHistory[s].state.inFlight) {
        deferPowerDailyHistoryRetry(s);
      }
    }
    return;
  }

  uint8_t slot = 0;
  String documentId;
  if (!parseHistoryUid(uid, prefix, slot, documentId)) return;

  if (!pendingPowerDailyHistory[slot].state.pending || pendingPowerDailyHistory[slot].documentId != documentId) {
    return;
  }

  if (!result.isError() && !result.available()) return;
  if (result.isError() && !dailyHistoryResultCompletes(result.error().code())) {
    Serial.printf("Firestore daily history error [%s]: %s\n",
                  slaveSlots[slot].deviceId, result.error().message().c_str());
    deferPowerDailyHistoryRetry(slot);
    return;
  }

  completedPowerDailyHistoryDate[slot] = pendingPowerDailyHistory[slot].factoryDate;
  dailyHistoryMarkCompleted(pendingPowerDailyHistory[slot].state);
  pendingPowerDailyHistory[slot] = PendingPowerDailyHistory();
  Serial.printf("Firestore daily history saved [%s]: %s\n",
                slaveSlots[slot].deviceId, documentId.c_str());
}

static bool canEnqueuePowerHistory() {
  return fbInitialized && firebaseApp.ready() && WiFi.status() == WL_CONNECTED && firebaseClient.taskCount() < FIREBASE_FIRESTORE_QUEUE_THRESHOLD;
}

static void setPendingPowerHistory(uint8_t slot, const String &intervalKey) {
  pendingPowerHistory[slot].valid = true;
  pendingPowerHistory[slot].inFlight = false;
  pendingPowerHistory[slot].retryNotBefore = 0;
  pendingPowerHistory[slot].intervalKey = intervalKey;
  pendingPowerHistory[slot].reading = slaveSlots[slot].reading;
}

static void enqueuePowerHistory(uint8_t slot) {
  if (!canEnqueuePowerHistory()
      || pendingPowerHistory[slot].inFlight
      || (pendingPowerHistory[slot].retryNotBefore != 0
          && static_cast<long>(millis() - pendingPowerHistory[slot].retryNotBefore) < 0)) {
    return;
  }

  Document<Values::Value> doc;
  if (!buildPowerHistoryDocument(pendingPowerHistory[slot].reading, doc)) {
    pendingPowerHistory[slot] = PendingPowerHistory();
    return;
  }

  const String uid = String("powerHistory-") + firebaseSessionGeneration + "-" + String(slot) + "-" + pendingPowerHistory[slot].intervalKey;
  const String documentPath = String("projects/power-monitoring/devices/") + slaveSlots[slot].deviceId + "/history/" + pendingPowerHistory[slot].intervalKey;
  const size_t taskCountBefore = firebaseClient.taskCount();
  pendingPowerHistory[slot].inFlight = true;
  FirestoreDocs.createDocument(firebaseClient, Firestore::Parent(FIREBASE_PROJECT_ID),
                               documentPath, DocumentMask(), doc, powerHistoryResult, uid);
  if (firebaseClient.taskCount() == taskCountBefore && pendingPowerHistory[slot].inFlight) {
    deferPowerHistoryRetry(slot);
  }
}

static bool currentFactoryDate(char *factoryDate, size_t factoryDateSize,
                               char *documentId, size_t documentIdSize,
                               int &hour, int &minute) {
  const time_t now = time(nullptr);
  if (now <= 1700000000) return false;
  struct tm local;
  if (localtime_r(&now, &local) == nullptr) return false;
  hour = local.tm_hour;
  minute = local.tm_min;
  return formatFactoryDate(local.tm_year + 1900, local.tm_mon + 1, local.tm_mday,
                           factoryDate, factoryDateSize)
         && formatDailyDocumentId(local.tm_year + 1900, local.tm_mon + 1, local.tm_mday,
                                  documentId, documentIdSize);
}

static void setPendingPowerDailyHistory(uint8_t slot, const String &factoryDate, const String &documentId) {
  pendingPowerDailyHistory[slot].state.pending = true;
  pendingPowerDailyHistory[slot].state.inFlight = false;
  pendingPowerDailyHistory[slot].retryNotBefore = 0;
  pendingPowerDailyHistory[slot].factoryDate = factoryDate;
  pendingPowerDailyHistory[slot].documentId = documentId;
  pendingPowerDailyHistory[slot].reading = slaveSlots[slot].reading;
}

static bool canEnqueuePowerDailyHistory() {
  return fbInitialized && firebaseApp.ready() && WiFi.status() == WL_CONNECTED
         && firebaseClient.taskCount() < FIREBASE_FIRESTORE_QUEUE_THRESHOLD;
}

static void enqueuePowerDailyHistory(uint8_t slot) {
  const bool retryBlocked = pendingPowerDailyHistory[slot].retryNotBefore != 0
                            && static_cast<long>(millis() - pendingPowerDailyHistory[slot].retryNotBefore) < 0;
  if (!canEnqueuePowerDailyHistory()
      || !dailyHistoryCanEnqueue(pendingPowerDailyHistory[slot].state, retryBlocked)) {
    return;
  }

  Document<Values::Value> doc;
  if (!buildPowerDailyHistoryDocument(pendingPowerDailyHistory[slot].reading,
                                      pendingPowerDailyHistory[slot].factoryDate, doc)) {
    pendingPowerDailyHistory[slot] = PendingPowerDailyHistory();
    return;
  }

  const String uid = String("powerDailyHistory-") + firebaseSessionGeneration + "-" + String(slot) + "-"
                     + pendingPowerDailyHistory[slot].documentId;
  const String documentPath = String("projects/power-monitoring/devices/") + slaveSlots[slot].deviceId
                              + "/dailyHistory/" + pendingPowerDailyHistory[slot].documentId;
  const size_t taskCountBefore = firebaseClient.taskCount();
  dailyHistoryMarkEnqueued(pendingPowerDailyHistory[slot].state);
  FirestoreDocs.createDocument(firebaseClient, Firestore::Parent(FIREBASE_PROJECT_ID),
                               documentPath, DocumentMask(), doc, powerDailyHistoryResult, uid);
  if (firebaseClient.taskCount() == taskCountBefore && pendingPowerDailyHistory[slot].state.inFlight) {
    deferPowerDailyHistoryRetry(slot);
  }
}

void servicePowerHistory() {
  if (!firebaseApp.ready() || !timeReady) return;

  for (uint8_t s = 0; s < MAX_MODBUS_SLAVES; s++) {
    if (!slaveSlots[s].discovered) continue;
    if (isPowerHistoryReadingValid(slaveSlots[s].reading)) {
      const String currentIntervalKey = powerHistoryIntervalKey(slaveSlots[s].reading.timestamp);
      if (!pendingPowerHistory[s].valid) {
        if (currentIntervalKey != completedPowerHistoryInterval[s]) {
          setPendingPowerHistory(s, currentIntervalKey);
        }
      } else if (!pendingPowerHistory[s].inFlight && pendingPowerHistory[s].intervalKey != currentIntervalKey) {
        setPendingPowerHistory(s, currentIntervalKey);
      }
    }
    if (pendingPowerHistory[s].valid) {
      enqueuePowerHistory(s);
    }
  }
}

void servicePowerDailyHistory() {
  if (!firebaseApp.ready() || !timeReady) return;

  char factoryDate[16];
  char documentId[12];
  int hour = 0;
  int minute = 0;
  if (!currentFactoryDate(factoryDate, sizeof(factoryDate), documentId, sizeof(documentId), hour, minute)
      || !isDailyHistoryDue(hour, minute)) {
    return;
  }

  const String currentFactoryDateValue(factoryDate);
  const String currentDocumentId(documentId);
  for (uint8_t s = 0; s < MAX_MODBUS_SLAVES; s++) {
    if (!slaveSlots[s].discovered) continue;
    if (isPowerHistoryReadingValid(slaveSlots[s].reading)
        && dailyHistoryCanCaptureNewDate(pendingPowerDailyHistory[s].state)) {
      if (currentFactoryDateValue != completedPowerDailyHistoryDate[s]) {
        setPendingPowerDailyHistory(s, currentFactoryDateValue, currentDocumentId);
      }
    }
    if (pendingPowerDailyHistory[s].state.pending) {
      enqueuePowerDailyHistory(s);
    }
  }
}

void powerHistoryOnFirebaseSessionShutdown() {
  for (uint8_t s = 0; s < MAX_MODBUS_SLAVES; s++) {
    if (pendingPowerHistory[s].valid) {
      pendingPowerHistory[s].inFlight = false;
      pendingPowerHistory[s].retryNotBefore = 0;
    }
  }
}

void powerDailyHistoryOnFirebaseSessionShutdown() {
  for (uint8_t s = 0; s < MAX_MODBUS_SLAVES; s++) {
    if (pendingPowerDailyHistory[s].state.pending) {
      pendingPowerDailyHistory[s].state.inFlight = false;
      pendingPowerDailyHistory[s].retryNotBefore = 0;
    }
  }
}
