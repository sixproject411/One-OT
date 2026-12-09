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

struct PendingPowerDailyHistory {
  DailyHistoryUploadState state;
  unsigned long retryNotBefore = 0;
  String factoryDate;
  String documentId;
  PowerReading reading;
};

static PendingPowerDailyHistory pendingPowerDailyHistory;
static String completedPowerDailyHistoryDate;
static constexpr unsigned long POWER_DAILY_HISTORY_RETRY_BACKOFF_MS = 15000UL;

static void deferPowerHistoryRetry() {
  pendingPowerHistory.inFlight = false;
  pendingPowerHistory.retryNotBefore = millis() + POWER_HISTORY_RETRY_BACKOFF_MS;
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
  if (separator < 0 || suffix.substring(0, separator).toInt() != static_cast<int>(firebaseSessionGeneration)) {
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

static void deferPowerDailyHistoryRetry() {
  dailyHistoryMarkRetry(pendingPowerDailyHistory.state);
  pendingPowerDailyHistory.retryNotBefore = millis() + POWER_DAILY_HISTORY_RETRY_BACKOFF_MS;
}

static void powerDailyHistoryResult(AsyncResult &result) {
  if (!result.isResult()) return;

  const String prefix = "powerDailyHistory-";
  const String uid = result.uid();
  if (uid.length() == 0) {
    if (pendingPowerDailyHistory.state.pending) deferPowerDailyHistoryRetry();
    return;
  }
  if (!uid.startsWith(prefix)) return;

  const String suffix = uid.substring(prefix.length());
  const int separator = suffix.indexOf('-');
  if (separator < 0 || suffix.substring(0, separator).toInt() != static_cast<int>(firebaseSessionGeneration)) {
    return;
  }

  const String documentId = suffix.substring(separator + 1);
  if (!pendingPowerDailyHistory.state.pending || pendingPowerDailyHistory.documentId != documentId) {
    return;
  }

  if (!result.isError() && !result.available()) return;
  if (result.isError() && !dailyHistoryResultCompletes(result.error().code())) {
    Serial.printf("Firestore daily history error: %s\n", result.error().message().c_str());
    deferPowerDailyHistoryRetry();
    return;
  }

  completedPowerDailyHistoryDate = pendingPowerDailyHistory.factoryDate;
  dailyHistoryMarkCompleted(pendingPowerDailyHistory.state);
  pendingPowerDailyHistory = PendingPowerDailyHistory();
  Serial.printf("Firestore daily history saved: %s\n", documentId.c_str());
}

static bool canEnqueuePowerHistory() {
  return fbInitialized && firebaseApp.ready() && WiFi.status() == WL_CONNECTED && firebaseClient.taskCount() < FIREBASE_FIRESTORE_QUEUE_THRESHOLD;
}

static void setPendingPowerHistory(const String &intervalKey) {
  pendingPowerHistory.valid = true;
  pendingPowerHistory.inFlight = false;
  pendingPowerHistory.retryNotBefore = 0;
  pendingPowerHistory.intervalKey = intervalKey;
  pendingPowerHistory.reading = lastReading;
}

static void enqueuePowerHistory() {
  if (!canEnqueuePowerHistory() || pendingPowerHistory.inFlight || (pendingPowerHistory.retryNotBefore != 0 && static_cast<long>(millis() - pendingPowerHistory.retryNotBefore) < 0)) {
    return;
  }

  Document<Values::Value> doc;
  if (!buildPowerHistoryDocument(pendingPowerHistory.reading, doc)) {
    pendingPowerHistory = PendingPowerHistory();
    return;
  }

  const String uid = String("powerHistory-") + firebaseSessionGeneration + "-" + pendingPowerHistory.intervalKey;
  const String documentPath = String("projects/power-monitoring/devices/") + DEVICE_ID + "/history/" + pendingPowerHistory.intervalKey;
  const size_t taskCountBefore = firebaseClient.taskCount();
  pendingPowerHistory.inFlight = true;
  FirestoreDocs.createDocument(firebaseClient, Firestore::Parent(FIREBASE_PROJECT_ID),
                               documentPath, DocumentMask(), doc, powerHistoryResult, uid);
  if (firebaseClient.taskCount() == taskCountBefore && pendingPowerHistory.inFlight) {
    deferPowerHistoryRetry();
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

static void setPendingPowerDailyHistory(const String &factoryDate, const String &documentId) {
  pendingPowerDailyHistory.state.pending = true;
  pendingPowerDailyHistory.state.inFlight = false;
  pendingPowerDailyHistory.retryNotBefore = 0;
  pendingPowerDailyHistory.factoryDate = factoryDate;
  pendingPowerDailyHistory.documentId = documentId;
  pendingPowerDailyHistory.reading = lastReading;
}

static bool canEnqueuePowerDailyHistory() {
  return fbInitialized && firebaseApp.ready() && WiFi.status() == WL_CONNECTED
         && firebaseClient.taskCount() < FIREBASE_FIRESTORE_QUEUE_THRESHOLD;
}

static void enqueuePowerDailyHistory() {
  const bool retryBlocked = pendingPowerDailyHistory.retryNotBefore != 0
                            && static_cast<long>(millis() - pendingPowerDailyHistory.retryNotBefore) < 0;
  if (!canEnqueuePowerDailyHistory()
      || !dailyHistoryCanEnqueue(pendingPowerDailyHistory.state, retryBlocked)) {
    return;
  }

  Document<Values::Value> doc;
  if (!buildPowerDailyHistoryDocument(pendingPowerDailyHistory.reading,
                                      pendingPowerDailyHistory.factoryDate, doc)) {
    pendingPowerDailyHistory = PendingPowerDailyHistory();
    return;
  }

  const String uid = String("powerDailyHistory-") + firebaseSessionGeneration + "-"
                     + pendingPowerDailyHistory.documentId;
  const String documentPath = String("projects/power-monitoring/devices/") + DEVICE_ID
                              + "/dailyHistory/" + pendingPowerDailyHistory.documentId;
  const size_t taskCountBefore = firebaseClient.taskCount();
  dailyHistoryMarkEnqueued(pendingPowerDailyHistory.state);
  FirestoreDocs.createDocument(firebaseClient, Firestore::Parent(FIREBASE_PROJECT_ID),
                               documentPath, DocumentMask(), doc, powerDailyHistoryResult, uid);
  if (firebaseClient.taskCount() == taskCountBefore && pendingPowerDailyHistory.state.inFlight) {
    deferPowerDailyHistoryRetry();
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

void servicePowerDailyHistory() {
  if (!firebaseApp.ready() || !timeReady || !isPowerHistoryReadingValid(lastReading)) return;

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
  if (dailyHistoryCanCaptureNewDate(pendingPowerDailyHistory.state)) {
    if (currentFactoryDateValue == completedPowerDailyHistoryDate) return;
    setPendingPowerDailyHistory(currentFactoryDateValue, currentDocumentId);
  }

  enqueuePowerDailyHistory();
}

void powerHistoryOnFirebaseSessionShutdown() {
  if (pendingPowerHistory.valid) {
    pendingPowerHistory.inFlight = false;
    pendingPowerHistory.retryNotBefore = 0;
  }
}

void powerDailyHistoryOnFirebaseSessionShutdown() {
  if (pendingPowerDailyHistory.state.pending) {
    pendingPowerDailyHistory.state.inFlight = false;
    pendingPowerDailyHistory.retryNotBefore = 0;
  }
}
