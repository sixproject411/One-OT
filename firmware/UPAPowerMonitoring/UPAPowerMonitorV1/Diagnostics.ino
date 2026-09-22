#include <esp_system.h>
#include <esp_heap_caps.h>
#include <string.h>

#if CONFIG_IDF_TARGET_ESP32
#include <esp32/rom/rtc.h>
#elif CONFIG_IDF_TARGET_ESP32S2
#include <esp32s2/rom/rtc.h>
#elif CONFIG_IDF_TARGET_ESP32C2
#include <esp32c2/rom/rtc.h>
#elif CONFIG_IDF_TARGET_ESP32C3
#include <esp32c3/rom/rtc.h>
#elif CONFIG_IDF_TARGET_ESP32S3
#include <esp32s3/rom/rtc.h>
#elif CONFIG_IDF_TARGET_ESP32C6
#include <esp32c6/rom/rtc.h>
#elif CONFIG_IDF_TARGET_ESP32H2
#include <esp32h2/rom/rtc.h>
#elif CONFIG_IDF_TARGET_ESP32P4
#include <esp32p4/rom/rtc.h>
#elif CONFIG_IDF_TARGET_ESP32C5
#include <esp32c5/rom/rtc.h>
#else
#error "Unsupported ESP32 target for reset diagnostics"
#endif

#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
#include <esp32-hal.h>
#define UPA_DIAG_PANIC_HANDLER 1
#endif

namespace {
constexpr uint32_t DIAGNOSTICS_MAGIC = 0x44504731UL;
constexpr uint32_t DIAGNOSTICS_RTC_VERSION = 2UL;
constexpr uint32_t DIAGNOSTICS_PANIC_VERSION = 2UL;
constexpr uint32_t DIAGNOSTICS_PANIC_RESET_REASON = 4UL;
constexpr uint32_t DIAGNOSTICS_RESET_PENDING_MAGIC = 0x44505231UL;
constexpr uint32_t DIAGNOSTICS_RESET_PENDING_VERSION = 2UL;
constexpr uint32_t HEARTBEAT_INTERVAL_MS = 10000UL;
constexpr unsigned long DIAGNOSTICS_RETRY_BACKOFF_MS = 15000UL;
constexpr uint8_t DIAGNOSTICS_BACKTRACE_MAX = 16;
constexpr size_t DIAGNOSTICS_DOCUMENT_ID_MAX = 48;

struct DiagnosticsRtcState {
  uint32_t magic;
  uint32_t version;
  uint32_t length;
  uint32_t bootCount;
  unsigned long lastCheckpointAt;
  unsigned long maxLoopGap;
  uint32_t lastUptimeMs;
  uint32_t lastFreeHeap;
  uint32_t lastMinFreeHeap;
  uint32_t lastMaxBlock;
  uint64_t lastOccurrenceEpochMillis;
  char lastCheckpoint[32];
};

struct DiagnosticsPendingResetState {
  uint32_t magic;
  uint32_t version;
  uint32_t length;
  char documentId[DIAGNOSTICS_DOCUMENT_ID_MAX];
  uint32_t bootCount;
  uint32_t resetReason;
  uint32_t raw0;
  uint32_t raw1;
  uint32_t uptimeSeconds;
  uint32_t freeHeap;
  uint32_t minFreeHeap;
  uint32_t maxBlock;
  uint32_t loopMaxGap;
  uint64_t occurrenceEpochMillis;
  char checkpoint[32];
};

struct DiagnosticsResetSnapshot {
  bool valid = false;
  String documentId;
  uint32_t bootCount = 0;
  uint32_t resetReason = 0;
  uint32_t raw0 = 0;
  uint32_t raw1 = 0;
  uint32_t uptimeSeconds = 0;
  uint32_t freeHeap = 0;
  uint32_t minFreeHeap = 0;
  uint32_t maxBlock = 0;
  uint32_t loopMaxGap = 0;
  uint64_t occurrenceEpochMillis = 0;
  char checkpoint[32] = "";
};

#if defined(UPA_DIAG_PANIC_HANDLER)
struct DiagnosticsPanicState {
  uint32_t magic;
  uint32_t version;
  uint32_t length;
  uint32_t bootCount;
  uint32_t uptimeMs;
  uint32_t freeHeap;
  uint32_t minFreeHeap;
  uint32_t resetReason;
  uint32_t raw0;
  uint32_t raw1;
  uint64_t occurrenceEpochMillis;
  int32_t core;
  uint32_t pc;
  bool backtraceCorrupt;
  bool backtraceContinues;
  uint8_t backtraceLen;
  uint32_t backtrace[DIAGNOSTICS_BACKTRACE_MAX];
  char reason[48];
  char checkpoint[32];
};
#endif

RTC_NOINIT_ATTR DiagnosticsRtcState diagnosticsRtc;
RTC_NOINIT_ATTR DiagnosticsPendingResetState diagnosticsPendingReset;
#if defined(UPA_DIAG_PANIC_HANDLER)
RTC_NOINIT_ATTR DiagnosticsPanicState diagnosticsPanic;
#endif
char lastCheckpoint[32] = "boot";
unsigned long lastCheckpointAt = 0;
unsigned long lastLoopAt = 0;
unsigned long maxLoopGap = 0;
unsigned long lastHeartbeatAt = 0;
const char *lastRestartReason = "none";
uint32_t currentResetReason = 0;
uint32_t currentRawResetReason0 = 0;
uint32_t currentRawResetReason1 = 0;
char previousCheckpoint[32] = "";
unsigned long previousCheckpointAt = 0;
unsigned long previousMaxLoopGap = 0;
uint32_t previousUptimeMs = 0;
uint32_t previousFreeHeap = 0;
uint32_t previousMinFreeHeap = 0;
uint32_t previousMaxBlock = 0;
uint64_t previousOccurrenceEpochMillis = 0;
bool resetHistoryPending = false;
bool resetHistoryInFlight = false;
bool crashLogPending = false;
bool crashLogInFlight = false;
String resetHistoryDocumentId;
String crashLogDocumentId;
unsigned long resetHistoryRetryNotBefore = 0;
unsigned long crashLogRetryNotBefore = 0;
DiagnosticsResetSnapshot pendingResetSnapshot;
bool resetHistoryWaitingForCurrent = false;
}

#if defined(UPA_DIAG_PANIC_HANDLER)
static void diagnosticsPanicHandler(arduino_panic_info_t *info, void *) {
  diagnosticsPanic.magic = DIAGNOSTICS_MAGIC;
  diagnosticsPanic.version = DIAGNOSTICS_PANIC_VERSION;
  diagnosticsPanic.length = sizeof(DiagnosticsPanicState);
  diagnosticsPanic.bootCount = diagnosticsRtc.bootCount;
  diagnosticsPanic.uptimeMs = millis();
  diagnosticsPanic.freeHeap = ESP.getFreeHeap();
  diagnosticsPanic.minFreeHeap = ESP.getMinFreeHeap();
  diagnosticsPanic.resetReason = DIAGNOSTICS_PANIC_RESET_REASON;
  diagnosticsPanic.raw0 = currentRawResetReason0;
  diagnosticsPanic.raw1 = currentRawResetReason1;
  diagnosticsPanic.occurrenceEpochMillis = diagnosticsRtc.lastOccurrenceEpochMillis;
  diagnosticsPanic.core = info != nullptr ? info->core : -1;
  diagnosticsPanic.pc = info != nullptr ? reinterpret_cast<uint32_t>(info->pc) : 0;
  diagnosticsPanic.backtraceCorrupt = info != nullptr ? info->backtrace_corrupt : false;
  diagnosticsPanic.backtraceContinues = info != nullptr ? info->backtrace_continues : false;
  diagnosticsPanic.backtraceLen = 0;
  if (info != nullptr) {
    diagnosticsPanic.backtraceLen = min(static_cast<unsigned int>(DIAGNOSTICS_BACKTRACE_MAX), info->backtrace_len);
    for (uint8_t index = 0; index < diagnosticsPanic.backtraceLen; index++) {
      diagnosticsPanic.backtrace[index] = info->backtrace[index];
    }
  }
  strncpy(diagnosticsPanic.reason, info != nullptr && info->reason != nullptr ? info->reason : "panic", sizeof(diagnosticsPanic.reason) - 1);
  diagnosticsPanic.reason[sizeof(diagnosticsPanic.reason) - 1] = '\0';
  strncpy(diagnosticsPanic.checkpoint, lastCheckpoint, sizeof(diagnosticsPanic.checkpoint) - 1);
  diagnosticsPanic.checkpoint[sizeof(diagnosticsPanic.checkpoint) - 1] = '\0';
}
#endif

static bool diagnosticsRtcStateValid() {
  return diagnosticsRtc.magic == DIAGNOSTICS_MAGIC
         && diagnosticsRtc.version == DIAGNOSTICS_RTC_VERSION
         && diagnosticsRtc.length == sizeof(DiagnosticsRtcState);
}

static bool diagnosticsPendingResetStateValid() {
  return diagnosticsPendingReset.magic == DIAGNOSTICS_RESET_PENDING_MAGIC
         && diagnosticsPendingReset.version == DIAGNOSTICS_RESET_PENDING_VERSION
         && diagnosticsPendingReset.length == sizeof(DiagnosticsPendingResetState)
         && diagnosticsPendingReset.documentId[0] != '\0';
}

#if defined(UPA_DIAG_PANIC_HANDLER)
static bool diagnosticsPanicStateValid() {
  return diagnosticsPanic.magic == DIAGNOSTICS_MAGIC
         && diagnosticsPanic.version == DIAGNOSTICS_PANIC_VERSION
         && diagnosticsPanic.length == sizeof(DiagnosticsPanicState);
}

static String diagnosticsCrashDocumentId() {
  return String("b") + diagnosticsPanic.bootCount + "-" + diagnosticsPanic.uptimeMs + "-" + String(static_cast<unsigned long>(diagnosticsPanic.pc), HEX);
}
#endif

static void printHeap(const char *tag) {
#if UPA_POWER_DIAGNOSTICS >= UPA_DIAG_NORMAL
  Serial.printf("[DIAG][HEAP] %s| free=%lu| min=%lu| maxBlock=%lu\n",
                tag,
                static_cast<unsigned long>(ESP.getFreeHeap()),
                static_cast<unsigned long>(ESP.getMinFreeHeap()),
                static_cast<unsigned long>(heap_caps_get_largest_free_block(MALLOC_CAP_8BIT)));
#else
  (void)tag;
#endif
}

static void diagnosticsCreateCurrentResetSnapshot();

void diagnosticsBegin() {
  const bool previousStateValid = diagnosticsRtcStateValid();
  if (previousStateValid) {
    strncpy(previousCheckpoint, diagnosticsRtc.lastCheckpoint, sizeof(previousCheckpoint) - 1);
    previousCheckpoint[sizeof(previousCheckpoint) - 1] = '\0';
    previousCheckpointAt = diagnosticsRtc.lastCheckpointAt;
    previousMaxLoopGap = diagnosticsRtc.maxLoopGap;
    previousUptimeMs = diagnosticsRtc.lastUptimeMs;
    previousFreeHeap = diagnosticsRtc.lastFreeHeap;
    previousMinFreeHeap = diagnosticsRtc.lastMinFreeHeap;
    previousMaxBlock = diagnosticsRtc.lastMaxBlock;
    previousOccurrenceEpochMillis = diagnosticsRtc.lastOccurrenceEpochMillis;
  }
  if (!previousStateValid) {
    diagnosticsRtc.magic = DIAGNOSTICS_MAGIC;
    diagnosticsRtc.version = DIAGNOSTICS_RTC_VERSION;
    diagnosticsRtc.length = sizeof(DiagnosticsRtcState);
    diagnosticsRtc.bootCount = 0;
    diagnosticsRtc.lastCheckpointAt = 0;
    diagnosticsRtc.maxLoopGap = 0;
    diagnosticsRtc.lastUptimeMs = 0;
    diagnosticsRtc.lastFreeHeap = 0;
    diagnosticsRtc.lastMinFreeHeap = 0;
    diagnosticsRtc.lastMaxBlock = 0;
    diagnosticsRtc.lastOccurrenceEpochMillis = 0;
    strncpy(diagnosticsRtc.lastCheckpoint, "boot", sizeof(diagnosticsRtc.lastCheckpoint));
  }
  diagnosticsRtc.bootCount++;
  diagnosticsRtc.maxLoopGap = 0;
  diagnosticsRtc.lastUptimeMs = 0;
  diagnosticsRtc.lastFreeHeap = 0;
  diagnosticsRtc.lastMinFreeHeap = 0;
  diagnosticsRtc.lastMaxBlock = 0;
  diagnosticsRtc.lastOccurrenceEpochMillis = 0;

  const uint32_t rawCore0 = rtc_get_reset_reason(0);
  const uint32_t rawCore1 = rtc_get_reset_reason(1);
  const esp_reset_reason_t reason = esp_reset_reason();
  currentResetReason = static_cast<uint32_t>(reason);
  currentRawResetReason0 = rawCore0;
  currentRawResetReason1 = rawCore1;

  if (diagnosticsPendingResetStateValid()) {
    pendingResetSnapshot.valid = true;
    pendingResetSnapshot.documentId = diagnosticsPendingReset.documentId;
    pendingResetSnapshot.bootCount = diagnosticsPendingReset.bootCount;
    pendingResetSnapshot.resetReason = diagnosticsPendingReset.resetReason;
    pendingResetSnapshot.raw0 = diagnosticsPendingReset.raw0;
    pendingResetSnapshot.raw1 = diagnosticsPendingReset.raw1;
    pendingResetSnapshot.uptimeSeconds = diagnosticsPendingReset.uptimeSeconds;
    pendingResetSnapshot.freeHeap = diagnosticsPendingReset.freeHeap;
    pendingResetSnapshot.minFreeHeap = diagnosticsPendingReset.minFreeHeap;
    pendingResetSnapshot.maxBlock = diagnosticsPendingReset.maxBlock;
    pendingResetSnapshot.loopMaxGap = diagnosticsPendingReset.loopMaxGap;
    pendingResetSnapshot.occurrenceEpochMillis = diagnosticsPendingReset.occurrenceEpochMillis;
    strncpy(pendingResetSnapshot.checkpoint, diagnosticsPendingReset.checkpoint, sizeof(pendingResetSnapshot.checkpoint) - 1);
    pendingResetSnapshot.checkpoint[sizeof(pendingResetSnapshot.checkpoint) - 1] = '\0';
    resetHistoryDocumentId = pendingResetSnapshot.documentId;
    resetHistoryPending = true;
    resetHistoryWaitingForCurrent = true;
  } else {
    pendingResetSnapshot.valid = false;
    resetHistoryWaitingForCurrent = false;
    diagnosticsCreateCurrentResetSnapshot();
  }

#if defined(UPA_DIAG_PANIC_HANDLER)
  if (diagnosticsPanicStateValid()) {
    Serial.printf("[DIAG][PANIC] core=%ld| pc=0x%08lx| reason=%s| corrupt=%s| continues=%s\n",
                  static_cast<long>(diagnosticsPanic.core),
                  static_cast<unsigned long>(diagnosticsPanic.pc),
                  diagnosticsPanic.reason,
                  diagnosticsPanic.backtraceCorrupt ? "true" : "false",
                  diagnosticsPanic.backtraceContinues ? "true" : "false");
    crashLogPending = true;
    crashLogDocumentId = diagnosticsCrashDocumentId();
  }
  set_arduino_panic_handler(diagnosticsPanicHandler, nullptr);
#endif

  Serial.printf("[DIAG][RESET] boot=%lu| esp=%d| raw0=%lu| raw1=%lu| raw0Name=%s| raw1Name=%s\n",
                static_cast<unsigned long>(diagnosticsRtc.bootCount),
                static_cast<int>(reason),
                static_cast<unsigned long>(rawCore0),
                static_cast<unsigned long>(rawCore1),
                upaResetReasonName(rawCore0),
                upaResetReasonName(rawCore1));
#if defined(ESP_ARDUINO_VERSION_STR)
  Serial.printf("[DIAG][RESET] arduino=%s\n", ESP_ARDUINO_VERSION_STR);
#endif
  diagnosticsCheckpoint("setup");
  printHeap("boot");
}

void diagnosticsCheckpoint(const char *name) {
  if (name == nullptr) return;
  strncpy(lastCheckpoint, name, sizeof(lastCheckpoint) - 1);
  lastCheckpoint[sizeof(lastCheckpoint) - 1] = '\0';
  lastCheckpointAt = millis();
  strncpy(diagnosticsRtc.lastCheckpoint, lastCheckpoint, sizeof(diagnosticsRtc.lastCheckpoint) - 1);
  diagnosticsRtc.lastCheckpoint[sizeof(diagnosticsRtc.lastCheckpoint) - 1] = '\0';
  diagnosticsRtc.lastCheckpointAt = lastCheckpointAt;
#if UPA_POWER_DIAGNOSTICS >= UPA_DIAG_TRACE
  Serial.printf("[DIAG][CHECKPOINT] %s| at=%lu\n", lastCheckpoint, lastCheckpointAt);
#endif
}

void diagnosticsLoop() {
  const unsigned long now = millis();
  diagnosticsRtc.lastUptimeMs = now;
  diagnosticsRtc.lastFreeHeap = ESP.getFreeHeap();
  diagnosticsRtc.lastMinFreeHeap = ESP.getMinFreeHeap();
  diagnosticsRtc.lastMaxBlock = heap_caps_get_largest_free_block(MALLOC_CAP_8BIT);
  const uint64_t occurrenceEpochMillis = epochMillis();
  if (occurrenceEpochMillis > 0) diagnosticsRtc.lastOccurrenceEpochMillis = occurrenceEpochMillis;
  if (lastLoopAt != 0) {
    const unsigned long gap = now - lastLoopAt;
    if (gap > maxLoopGap) maxLoopGap = gap;
    if (gap > diagnosticsRtc.maxLoopGap) diagnosticsRtc.maxLoopGap = gap;
#if UPA_POWER_DIAGNOSTICS >= UPA_DIAG_ERROR
    if (gap > 2000UL) {
      Serial.printf("[DIAG][HANG] loopGap=%lu| last=%s| checkpointAge=%lu\n",
                    gap, lastCheckpoint, now - lastCheckpointAt);
    }
#endif
  }
  lastLoopAt = now;

#if UPA_POWER_DIAGNOSTICS >= UPA_DIAG_NORMAL
  if (now - lastHeartbeatAt >= HEARTBEAT_INTERVAL_MS) {
    lastHeartbeatAt = now;
    Serial.printf("[DIAG][HEARTBEAT] uptime=%lu| loopMaxGap=%lu| last=%s| age=%lu\n",
                  now, maxLoopGap, lastCheckpoint, now - lastCheckpointAt);
    printHeap("heartbeat");
  }
#endif
}

void diagnosticsPrintHeap() {
  printHeap("manual");
}

void diagnosticsPrint() {
  const unsigned long now = millis();
  Serial.printf("[DIAG][STATE] uptime=%lu| boot=%lu| last=%s| age=%lu| loopMaxGap=%lu| restart=%s\n",
                now,
                static_cast<unsigned long>(diagnosticsRtc.bootCount),
                lastCheckpoint,
                now - lastCheckpointAt,
                maxLoopGap,
                lastRestartReason);
  printHeap("manual");
}

void diagnosticsNoteRestart(const char *reason) {
  lastRestartReason = reason != nullptr ? reason : "unknown";
  Serial.printf("[DIAG][RESTART] scheduled| reason=%s\n", lastRestartReason);
}

static bool canEnqueueDiagnostic() {
  return fbInitialized && firebaseApp.ready() && timeReady && WiFi.status() == WL_CONNECTED
         && firebaseClient.taskCount() < FIREBASE_FIRESTORE_QUEUE_THRESHOLD;
}

static void deferResetHistoryRetry() {
  resetHistoryInFlight = false;
  resetHistoryRetryNotBefore = millis() + DIAGNOSTICS_RETRY_BACKOFF_MS;
}

static void deferCrashLogRetry() {
  crashLogInFlight = false;
  crashLogRetryNotBefore = millis() + DIAGNOSTICS_RETRY_BACKOFF_MS;
}

static void persistResetSnapshot() {
  diagnosticsPendingReset.magic = DIAGNOSTICS_RESET_PENDING_MAGIC;
  diagnosticsPendingReset.version = DIAGNOSTICS_RESET_PENDING_VERSION;
  diagnosticsPendingReset.length = sizeof(DiagnosticsPendingResetState);
  strncpy(diagnosticsPendingReset.documentId, pendingResetSnapshot.documentId.c_str(), sizeof(diagnosticsPendingReset.documentId) - 1);
  diagnosticsPendingReset.documentId[sizeof(diagnosticsPendingReset.documentId) - 1] = '\0';
  diagnosticsPendingReset.bootCount = pendingResetSnapshot.bootCount;
  diagnosticsPendingReset.resetReason = pendingResetSnapshot.resetReason;
  diagnosticsPendingReset.raw0 = pendingResetSnapshot.raw0;
  diagnosticsPendingReset.raw1 = pendingResetSnapshot.raw1;
  diagnosticsPendingReset.uptimeSeconds = pendingResetSnapshot.uptimeSeconds;
  diagnosticsPendingReset.freeHeap = pendingResetSnapshot.freeHeap;
  diagnosticsPendingReset.minFreeHeap = pendingResetSnapshot.minFreeHeap;
  diagnosticsPendingReset.maxBlock = pendingResetSnapshot.maxBlock;
  diagnosticsPendingReset.loopMaxGap = pendingResetSnapshot.loopMaxGap;
  diagnosticsPendingReset.occurrenceEpochMillis = pendingResetSnapshot.occurrenceEpochMillis;
  strncpy(diagnosticsPendingReset.checkpoint, pendingResetSnapshot.checkpoint, sizeof(diagnosticsPendingReset.checkpoint) - 1);
  diagnosticsPendingReset.checkpoint[sizeof(diagnosticsPendingReset.checkpoint) - 1] = '\0';
}

static void diagnosticsCreateCurrentResetSnapshot() {
  pendingResetSnapshot.valid = true;
  pendingResetSnapshot.documentId = String(millis()) + "-" + String(static_cast<unsigned long>(esp_random()), HEX);
  pendingResetSnapshot.bootCount = diagnosticsRtc.bootCount;
  pendingResetSnapshot.resetReason = currentResetReason;
  pendingResetSnapshot.raw0 = currentRawResetReason0;
  pendingResetSnapshot.raw1 = currentRawResetReason1;
  pendingResetSnapshot.uptimeSeconds = previousUptimeMs / 1000UL;
  pendingResetSnapshot.freeHeap = previousFreeHeap;
  pendingResetSnapshot.minFreeHeap = previousMinFreeHeap;
  pendingResetSnapshot.maxBlock = previousMaxBlock;
  pendingResetSnapshot.loopMaxGap = previousMaxLoopGap;
  pendingResetSnapshot.occurrenceEpochMillis = previousOccurrenceEpochMillis;
  strncpy(pendingResetSnapshot.checkpoint, previousCheckpoint, sizeof(pendingResetSnapshot.checkpoint) - 1);
  pendingResetSnapshot.checkpoint[sizeof(pendingResetSnapshot.checkpoint) - 1] = '\0';
  resetHistoryDocumentId = pendingResetSnapshot.documentId;
  resetHistoryPending = true;
  persistResetSnapshot();
}

static void completeResetHistory() {
  resetHistoryInFlight = false;
  resetHistoryPending = false;
  resetHistoryRetryNotBefore = 0;
  diagnosticsPendingReset.magic = 0;
  pendingResetSnapshot.valid = false;
  if (resetHistoryWaitingForCurrent) {
    resetHistoryWaitingForCurrent = false;
    diagnosticsCreateCurrentResetSnapshot();
  }
}

static String diagnosticsTimestamp(uint64_t timestampMs) {
  const time_t seconds = static_cast<time_t>(timestampMs / 1000ULL);
  struct tm utc;
  gmtime_r(&seconds, &utc);
  char date[24];
  strftime(date, sizeof(date), "%Y-%m-%dT%H:%M:%S", &utc);
  char timestamp[32];
  snprintf(timestamp, sizeof(timestamp), "%s.%03uZ", date, static_cast<unsigned int>(timestampMs % 1000ULL));
  return String(timestamp);
}

static String diagnosticsEventTimestamp() {
  return diagnosticsTimestamp(epochMillis());
}

static String diagnosticsBacktrace() {
#if defined(UPA_DIAG_PANIC_HANDLER)
  String backtrace;
  for (uint8_t index = 0; index < diagnosticsPanic.backtraceLen; index++) {
    if (index > 0) backtrace += ' ';
    char address[12];
    snprintf(address, sizeof(address), "0x%08lx", static_cast<unsigned long>(diagnosticsPanic.backtrace[index]));
    backtrace += address;
  }
  return backtrace;
#else
  return String();
#endif
}

static bool diagnosticsResultMatchesSession(const String &uid, const char *prefix, const String &documentId) {
  if (!uid.startsWith(prefix)) return false;
  const String suffix = uid.substring(strlen(prefix));
  const int separator = suffix.indexOf('-');
  return separator >= 0
         && suffix.substring(0, separator).toInt() == static_cast<int>(firebaseSessionGeneration)
         && suffix.substring(separator + 1) == documentId;
}

static void diagnosticsFirestoreResult(AsyncResult &result) {
  if (!result.isResult()) return;
  const String uid = result.uid();
  if (uid.length() == 0) {
    if (resetHistoryInFlight) deferResetHistoryRetry();
    if (crashLogInFlight) deferCrashLogRetry();
    return;
  }
  if (uid.startsWith("powerDiagnosticReset-")) {
    if (!diagnosticsResultMatchesSession(uid, "powerDiagnosticReset-", resetHistoryDocumentId)) return;
    if (result.isError()) {
      resetHistoryInFlight = false;
      if (result.error().code() == 409) {
        completeResetHistory();
        Serial.println("[DIAG][FIRESTORE] reset already saved");
      } else {
        deferResetHistoryRetry();
        Serial.printf("[DIAG][FIRESTORE] reset error: %s\n", result.error().message().c_str());
      }
      return;
    }
    if (!result.available()) return;
    completeResetHistory();
    Serial.println("[DIAG][FIRESTORE] reset saved");
    return;
  }
  if (uid.startsWith("powerDiagnosticCrash-")) {
    if (!diagnosticsResultMatchesSession(uid, "powerDiagnosticCrash-", crashLogDocumentId)) return;
    if (result.isError()) {
      crashLogInFlight = false;
      if (result.error().code() == 409) {
        crashLogPending = false;
        crashLogRetryNotBefore = 0;
#if defined(UPA_DIAG_PANIC_HANDLER)
        diagnosticsPanic.magic = 0;
#endif
        Serial.println("[DIAG][FIRESTORE] crash already saved");
      } else {
        deferCrashLogRetry();
        Serial.printf("[DIAG][FIRESTORE] crash error: %s\n", result.error().message().c_str());
      }
      return;
    }
    if (!result.available()) return;
    crashLogInFlight = false;
    crashLogPending = false;
    crashLogRetryNotBefore = 0;
#if defined(UPA_DIAG_PANIC_HANDLER)
    diagnosticsPanic.magic = 0;
#endif
    Serial.println("[DIAG][FIRESTORE] crash saved");
  }
}

static void enqueueResetHistory() {
  if (!canEnqueueDiagnostic() || !resetHistoryPending || resetHistoryInFlight
      || (resetHistoryRetryNotBefore != 0 && static_cast<long>(millis() - resetHistoryRetryNotBefore) < 0)) return;
  if (!pendingResetSnapshot.valid) return;
  Document<Values::Value> doc("deviceId", Values::Value(Values::StringValue(DEVICE_ID)));
  doc.add("rr", Values::Value(Values::IntegerValue(static_cast<int64_t>(pendingResetSnapshot.resetReason))));
  doc.add("raw0", Values::Value(Values::IntegerValue(static_cast<int64_t>(pendingResetSnapshot.raw0))));
  doc.add("raw1", Values::Value(Values::IntegerValue(static_cast<int64_t>(pendingResetSnapshot.raw1))));
  doc.add("b", Values::Value(Values::IntegerValue(static_cast<int64_t>(pendingResetSnapshot.bootCount))));
  doc.add("uptimeSeconds", Values::Value(Values::IntegerValue(static_cast<int64_t>(pendingResetSnapshot.uptimeSeconds))));
  doc.add("freeHeap", Values::Value(Values::IntegerValue(static_cast<int64_t>(pendingResetSnapshot.freeHeap))));
  doc.add("minFreeHeap", Values::Value(Values::IntegerValue(static_cast<int64_t>(pendingResetSnapshot.minFreeHeap))));
  doc.add("maxBlock", Values::Value(Values::IntegerValue(static_cast<int64_t>(pendingResetSnapshot.maxBlock))));
  doc.add("loopMaxGap", Values::Value(Values::IntegerValue(static_cast<int64_t>(pendingResetSnapshot.loopMaxGap))));
  doc.add("checkpoint", Values::Value(Values::StringValue(pendingResetSnapshot.checkpoint)));
  const String eventAt = pendingResetSnapshot.occurrenceEpochMillis > 0
                           ? diagnosticsTimestamp(pendingResetSnapshot.occurrenceEpochMillis)
                           : diagnosticsEventTimestamp();
  doc.add("eventAt", Values::Value(Values::TimestampValue(eventAt)));
  const String path = String("projects/power-monitoring/resetHistory/") + DEVICE_ID + "-" + resetHistoryDocumentId;
  const size_t taskCountBefore = firebaseClient.taskCount();
  resetHistoryInFlight = true;
  FirestoreDocs.createDocument(firebaseClient, Firestore::Parent(FIREBASE_PROJECT_ID), path, DocumentMask(), doc, diagnosticsFirestoreResult, String("powerDiagnosticReset-") + firebaseSessionGeneration + "-" + resetHistoryDocumentId);
  if (firebaseClient.taskCount() == taskCountBefore && resetHistoryInFlight) deferResetHistoryRetry();
}

static void enqueueCrashLog() {
#if defined(UPA_DIAG_PANIC_HANDLER)
  if (!canEnqueueDiagnostic() || !crashLogPending || crashLogInFlight
      || (crashLogRetryNotBefore != 0 && static_cast<long>(millis() - crashLogRetryNotBefore) < 0)) return;
  Document<Values::Value> doc("deviceId", Values::Value(Values::StringValue(DEVICE_ID)));
  doc.add("b", Values::Value(Values::IntegerValue(static_cast<int64_t>(diagnosticsPanic.bootCount))));
  doc.add("prevB", Values::Value(Values::IntegerValue(static_cast<int64_t>(diagnosticsPanic.bootCount > 0 ? diagnosticsPanic.bootCount - 1 : 0))));
  doc.add("rr", Values::Value(Values::IntegerValue(static_cast<int64_t>(diagnosticsPanic.resetReason))));
  doc.add("raw0", Values::Value(Values::IntegerValue(static_cast<int64_t>(diagnosticsPanic.raw0))));
  doc.add("raw1", Values::Value(Values::IntegerValue(static_cast<int64_t>(diagnosticsPanic.raw1))));
  doc.add("uptimeMs", Values::Value(Values::IntegerValue(static_cast<int64_t>(diagnosticsPanic.uptimeMs))));
  doc.add("freeHeap", Values::Value(Values::IntegerValue(static_cast<int64_t>(diagnosticsPanic.freeHeap))));
  doc.add("minFreeHeap", Values::Value(Values::IntegerValue(static_cast<int64_t>(diagnosticsPanic.minFreeHeap))));
  doc.add("core", Values::Value(Values::IntegerValue(static_cast<int64_t>(diagnosticsPanic.core))));
  doc.add("programCounter", Values::Value(Values::IntegerValue(static_cast<int64_t>(diagnosticsPanic.pc))));
  doc.add("reason", Values::Value(Values::StringValue(diagnosticsPanic.reason)));
  doc.add("backtrace", Values::Value(Values::StringValue(diagnosticsBacktrace())));
  doc.add("backtraceCorrupt", Values::Value(Values::BooleanValue(diagnosticsPanic.backtraceCorrupt)));
  doc.add("backtraceContinues", Values::Value(Values::BooleanValue(diagnosticsPanic.backtraceContinues)));
  doc.add("checkpoint", Values::Value(Values::StringValue(diagnosticsPanic.checkpoint)));
  const String eventAt = diagnosticsPanic.occurrenceEpochMillis > 0
                           ? diagnosticsTimestamp(diagnosticsPanic.occurrenceEpochMillis)
                           : diagnosticsEventTimestamp();
  doc.add("eventAt", Values::Value(Values::TimestampValue(eventAt)));
  const String path = String("projects/power-monitoring/crashLog/") + DEVICE_ID + "-" + crashLogDocumentId;
  const size_t taskCountBefore = firebaseClient.taskCount();
  crashLogInFlight = true;
  FirestoreDocs.createDocument(firebaseClient, Firestore::Parent(FIREBASE_PROJECT_ID), path, DocumentMask(), doc, diagnosticsFirestoreResult, String("powerDiagnosticCrash-") + firebaseSessionGeneration + "-" + crashLogDocumentId);
  if (firebaseClient.taskCount() == taskCountBefore && crashLogInFlight) deferCrashLogRetry();
#else
  crashLogPending = false;
#endif
}

void serviceDiagnosticsHistory() {
  if (!canEnqueueDiagnostic()) return;
  enqueueResetHistory();
  if (!resetHistoryInFlight) enqueueCrashLog();
}

void diagnosticsOnFirebaseSessionShutdown() {
  resetHistoryInFlight = false;
  crashLogInFlight = false;
  resetHistoryRetryNotBefore = 0;
  crashLogRetryNotBefore = 0;
}
