struct PendingPowerHistory {
  bool valid = false;
  bool inFlight = false;
  unsigned long retryNotBefore = 0;
  String intervalKey;
  PowerReading reading;
};

static PendingPowerHistory pendingPowerHistory;
static String completedPowerHistoryInterval;
static constexpr unsigned long POWER_HISTORY_RETRY_BACKOFF_MS = 15000UL;

static void deferPowerHistoryRetry() {
  pendingPowerHistory.inFlight = false;
  pendingPowerHistory.retryNotBefore = millis() + POWER_HISTORY_RETRY_BACKOFF_MS;
}

static bool isPowerHistoryReadingValid(const PowerReading &reading) {
  return reading.timestamp != 0 && isUsable(reading.energy) &&
         isUsable(reading.power) && isUsable(reading.voltage) &&
         isUsable(reading.current) && isUsable(reading.powerFactor) &&
         isUsable(reading.frequency);
}

static String powerHistoryIntervalKey(uint64_t timestampMs) {
  const time_t intervalTime = static_cast<time_t>((timestampMs / 1000ULL / 900ULL) * 900ULL);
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

static bool buildPowerHistoryDocument(const PowerReading &reading,
                                      Document<Values::Value> &doc) {
  if (!isPowerHistoryReadingValid(reading)) {
    return false;
  }

  doc.add("timestamp", Values::Value(Values::TimestampValue(powerHistoryTimestamp(reading.timestamp))));
  doc.add("energyKwhDelivered", Values::Value(Values::DoubleValue(static_cast<double>(reading.energy))));
  doc.add("activePowerKw", Values::Value(Values::DoubleValue(static_cast<double>(reading.power))));
  doc.add("voltageAvg", Values::Value(Values::DoubleValue(static_cast<double>(reading.voltage))));
  doc.add("currentAvg", Values::Value(Values::DoubleValue(static_cast<double>(reading.current))));
  doc.add("powerFactor", Values::Value(Values::DoubleValue(static_cast<double>(reading.powerFactor))));
  doc.add("frequencyHz", Values::Value(Values::DoubleValue(static_cast<double>(reading.frequency))));
  return true;
}

static void powerHistoryResult(AsyncResult &result) {
  if (!result.isResult()) return;

  const String prefix = "powerHistory-";
  const String uid = result.uid();
  if (uid.length() == 0) {
    if (pendingPowerHistory.valid) deferPowerHistoryRetry();
    return;
  }
  if (!uid.startsWith(prefix)) return;

  const String suffix = uid.substring(prefix.length());
  const int separator = suffix.indexOf('-');
  if (separator < 0 || suffix.substring(0, separator).toInt() !=
                           static_cast<int>(firebaseSessionGeneration)) {
    return;
  }

  const String intervalKey = suffix.substring(separator + 1);
  if (!pendingPowerHistory.valid || pendingPowerHistory.intervalKey != intervalKey) {
    return;
  }

  if (!result.isError() && !result.available()) return;
  if (result.isError() && result.error().code() != 409) {
    Serial.printf("Firestore history error: %s\n", result.error().message().c_str());
    deferPowerHistoryRetry();
    return;
  }

  completedPowerHistoryInterval = pendingPowerHistory.intervalKey;
  pendingPowerHistory = PendingPowerHistory();
  Serial.printf("Firestore history saved: %s\n", intervalKey.c_str());
}

static bool canEnqueuePowerHistory() {
  return fbInitialized && firebaseApp.ready() && WiFi.status() == WL_CONNECTED &&
         firebaseClient.taskCount() < FIREBASE_FIRESTORE_QUEUE_THRESHOLD;
}

static void setPendingPowerHistory(const String &intervalKey) {
  pendingPowerHistory.valid = true;
  pendingPowerHistory.inFlight = false;
  pendingPowerHistory.retryNotBefore = 0;
  pendingPowerHistory.intervalKey = intervalKey;
  pendingPowerHistory.reading = lastReading;
}

static void enqueuePowerHistory() {
  if (!canEnqueuePowerHistory() || pendingPowerHistory.inFlight ||
      (pendingPowerHistory.retryNotBefore != 0 &&
       static_cast<long>(millis() - pendingPowerHistory.retryNotBefore) < 0)) {
    return;
  }

  Document<Values::Value> doc;
  if (!buildPowerHistoryDocument(pendingPowerHistory.reading, doc)) {
    pendingPowerHistory = PendingPowerHistory();
    return;
  }

  const String uid = String("powerHistory-") + firebaseSessionGeneration + "-" +
                     pendingPowerHistory.intervalKey;
  const String documentPath = String("projects/power-monitoring/devices/") +
                              DEVICE_ID + "/history/" + pendingPowerHistory.intervalKey;
  const size_t taskCountBefore = firebaseClient.taskCount();
  pendingPowerHistory.inFlight = true;
  FirestoreDocs.createDocument(firebaseClient, Firestore::Parent(FIREBASE_PROJECT_ID),
                               documentPath, DocumentMask(), doc, powerHistoryResult, uid);
  if (firebaseClient.taskCount() == taskCountBefore && pendingPowerHistory.inFlight) {
    deferPowerHistoryRetry();
  }
}

void servicePowerHistory() {
  if (!firebaseApp.ready() || !timeReady || !isPowerHistoryReadingValid(lastReading)) return;

  const String currentIntervalKey = powerHistoryIntervalKey(lastReading.timestamp);
  if (!pendingPowerHistory.valid) {
    if (currentIntervalKey == completedPowerHistoryInterval) return;
    setPendingPowerHistory(currentIntervalKey);
  } else if (!pendingPowerHistory.inFlight && pendingPowerHistory.intervalKey != currentIntervalKey) {
    setPendingPowerHistory(currentIntervalKey);
  }

  enqueuePowerHistory();
}

void powerHistoryOnFirebaseSessionShutdown() {
  if (pendingPowerHistory.valid) {
    pendingPowerHistory.inFlight = false;
    pendingPowerHistory.retryNotBefore = 0;
  }
}
