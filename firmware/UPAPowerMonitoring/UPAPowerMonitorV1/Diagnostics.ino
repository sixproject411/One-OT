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
constexpr uint32_t HEARTBEAT_INTERVAL_MS = 10000UL;

struct DiagnosticsRtcState {
  uint32_t magic;
  uint32_t bootCount;
};

#if defined(UPA_DIAG_PANIC_HANDLER)
struct DiagnosticsPanicState {
  uint32_t magic;
  int32_t core;
  uint32_t pc;
  bool backtraceCorrupt;
  bool backtraceContinues;
  char reason[48];
};
#endif

RTC_NOINIT_ATTR DiagnosticsRtcState diagnosticsRtc;
#if defined(UPA_DIAG_PANIC_HANDLER)
RTC_NOINIT_ATTR DiagnosticsPanicState diagnosticsPanic;
#endif
char lastCheckpoint[32] = "boot";
unsigned long lastCheckpointAt = 0;
unsigned long lastLoopAt = 0;
unsigned long maxLoopGap = 0;
unsigned long lastHeartbeatAt = 0;
const char *lastRestartReason = "none";
}

#if defined(UPA_DIAG_PANIC_HANDLER)
static void diagnosticsPanicHandler(arduino_panic_info_t *info, void *) {
  diagnosticsPanic.magic = DIAGNOSTICS_MAGIC;
  diagnosticsPanic.core = info != nullptr ? info->core : -1;
  diagnosticsPanic.pc = info != nullptr ? reinterpret_cast<uint32_t>(info->pc) : 0;
  diagnosticsPanic.backtraceCorrupt = info != nullptr ? info->backtrace_corrupt : false;
  diagnosticsPanic.backtraceContinues = info != nullptr ? info->backtrace_continues : false;
  strncpy(diagnosticsPanic.reason, info != nullptr && info->reason != nullptr ? info->reason : "panic", sizeof(diagnosticsPanic.reason) - 1);
  diagnosticsPanic.reason[sizeof(diagnosticsPanic.reason) - 1] = '\0';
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

void diagnosticsBegin() {
  if (diagnosticsRtc.magic != DIAGNOSTICS_MAGIC) {
    diagnosticsRtc.magic = DIAGNOSTICS_MAGIC;
    diagnosticsRtc.bootCount = 0;
  }
  diagnosticsRtc.bootCount++;

#if defined(UPA_DIAG_PANIC_HANDLER)
  if (diagnosticsPanic.magic == DIAGNOSTICS_MAGIC) {
    Serial.printf("[DIAG][PANIC] core=%ld| pc=0x%08lx| reason=%s| corrupt=%s| continues=%s\n",
                  static_cast<long>(diagnosticsPanic.core),
                  static_cast<unsigned long>(diagnosticsPanic.pc),
                  diagnosticsPanic.reason,
                  diagnosticsPanic.backtraceCorrupt ? "true" : "false",
                  diagnosticsPanic.backtraceContinues ? "true" : "false");
    diagnosticsPanic.magic = 0;
  }
  set_arduino_panic_handler(diagnosticsPanicHandler, nullptr);
#endif

  const uint32_t rawCore0 = rtc_get_reset_reason(0);
  const uint32_t rawCore1 = rtc_get_reset_reason(1);
  const esp_reset_reason_t reason = esp_reset_reason();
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
#if UPA_POWER_DIAGNOSTICS >= UPA_DIAG_TRACE
  Serial.printf("[DIAG][CHECKPOINT] %s| at=%lu\n", lastCheckpoint, lastCheckpointAt);
#endif
}

void diagnosticsLoop() {
  const unsigned long now = millis();
  if (lastLoopAt != 0) {
    const unsigned long gap = now - lastLoopAt;
    if (gap > maxLoopGap) maxLoopGap = gap;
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
