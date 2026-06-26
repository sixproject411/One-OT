struct CrashContext {
  uint32_t magic;
  uint16_t version;
  uint16_t length;
  uint32_t bootCount;
  uint32_t uptimeMs;
  uint32_t freeHeap;
  uint32_t minFreeHeap;
  int32_t core;
  uint32_t pc;
  uint8_t backtraceLen;
  bool backtraceCorrupt;
  bool backtraceContinues;
  uint32_t backtrace[CRASH_BACKTRACE_MAX];
  char reason[CRASH_REASON_MAX_LEN];
};

RTC_NOINIT_ATTR CrashContext previousCrashContext;

static bool crashContextAvailable = false;
static bool crashContextAwaitingAck = false;
static unsigned long lastCrashReportAttemptAt = 0;
static uint32_t observedMinFreeHeap = 0;
static unsigned long lastHeapMonitorAt = 0;

static void copyCrashReason(char *target, size_t targetSize, const char *source) {
  if (targetSize == 0) {
    return;
  }

  size_t i = 0;
  if (source != nullptr) {
    for (; i + 1 < targetSize && source[i] != '\0'; i++) {
      target[i] = source[i];
    }
  }
  target[i] = '\0';
}

void handleArduinoPanic(arduino_panic_info_t *info, void *) {
  previousCrashContext.magic = CRASH_LOG_MAGIC;
  previousCrashContext.version = CRASH_LOG_VERSION;
  previousCrashContext.length = sizeof(CrashContext);
  previousCrashContext.bootCount = bootCount;
  previousCrashContext.uptimeMs = millis();
  previousCrashContext.freeHeap = ESP.getFreeHeap();
  previousCrashContext.minFreeHeap = ESP.getMinFreeHeap();
  previousCrashContext.core = info != nullptr ? info->core : -1;
  previousCrashContext.pc = info != nullptr ? reinterpret_cast<uint32_t>(info->pc) : 0;
  previousCrashContext.backtraceLen = 0;
  previousCrashContext.backtraceCorrupt = info != nullptr ? info->backtrace_corrupt : false;
  previousCrashContext.backtraceContinues = info != nullptr ? info->backtrace_continues : false;

  if (info != nullptr) {
    const uint8_t count = min(static_cast<unsigned int>(CRASH_BACKTRACE_MAX), info->backtrace_len);
    previousCrashContext.backtraceLen = count;
    for (uint8_t i = 0; i < count; i++) {
      previousCrashContext.backtrace[i] = info->backtrace[i];
    }
    copyCrashReason(previousCrashContext.reason, sizeof(previousCrashContext.reason), info->reason);
  } else {
    copyCrashReason(previousCrashContext.reason, sizeof(previousCrashContext.reason), "panic");
  }
}

static bool isCrashContextValid() {
  return previousCrashContext.magic == CRASH_LOG_MAGIC &&
         previousCrashContext.version == CRASH_LOG_VERSION &&
         previousCrashContext.length == sizeof(CrashContext);
}

void initCrashLog() {
  observedMinFreeHeap = ESP.getMinFreeHeap();
  crashContextAvailable = isCrashContextValid();
  crashContextAwaitingAck = false;
  set_arduino_panic_handler(handleArduinoPanic, nullptr);
}

void updateHeapMonitor(unsigned long now) {
  if (now - lastHeapMonitorAt < HEAP_MONITOR_INTERVAL_MS) {
    return;
  }

  lastHeapMonitorAt = now;
  uint32_t minHeap = ESP.getMinFreeHeap();
  if (observedMinFreeHeap == 0 || minHeap < observedMinFreeHeap) {
    observedMinFreeHeap = minHeap;
  }
}

uint32_t getCurrentFreeHeap() {
  return ESP.getFreeHeap();
}

uint32_t getObservedMinFreeHeap() {
  uint32_t minHeap = ESP.getMinFreeHeap();
  if (observedMinFreeHeap == 0 || minHeap < observedMinFreeHeap) {
    observedMinFreeHeap = minHeap;
  }
  return observedMinFreeHeap;
}

static String buildCrashBacktraceString(const CrashContext &context) {
  String backtrace;
  backtrace.reserve(context.backtraceLen * 11);
  char addressBuffer[12];

  for (uint8_t i = 0; i < context.backtraceLen; i++) {
    if (i > 0) {
      backtrace += ' ';
    }
    snprintf(addressBuffer, sizeof(addressBuffer), "0x%08lx", static_cast<unsigned long>(context.backtrace[i]));
    backtrace += addressBuffer;
  }

  return backtrace;
}

void printPreviousCrashContext() {
  if (!crashContextAvailable) {
    return;
  }

  String backtrace = buildCrashBacktraceString(previousCrashContext);
  Serial.printf("CRASH: device: %s| prevBoot: %lu| uptimeMs: %lu| core: %ld| pc: 0x%08lx| reason: %s| freeHeap: %lu| minFreeHeap: %lu| corrupt: %s| continues: %s\n",
                currentDeviceId.c_str(),
                static_cast<unsigned long>(previousCrashContext.bootCount),
                static_cast<unsigned long>(previousCrashContext.uptimeMs),
                static_cast<long>(previousCrashContext.core),
                static_cast<unsigned long>(previousCrashContext.pc),
                previousCrashContext.reason,
                static_cast<unsigned long>(previousCrashContext.freeHeap),
                static_cast<unsigned long>(previousCrashContext.minFreeHeap),
                previousCrashContext.backtraceCorrupt ? "true" : "false",
                previousCrashContext.backtraceContinues ? "true" : "false");
  Serial.printf("CRASH: backtrace: %s\n", backtrace.c_str());
  Serial.printf("CRASH: decode: xtensa-esp32-elf-addr2line -pfiaC -e firmware.elf 0x%08lx %s\n",
                static_cast<unsigned long>(previousCrashContext.pc), backtrace.c_str());
}

void clearPreviousCrashContext() {
  previousCrashContext.magic = 0;
  crashContextAvailable = false;
  crashContextAwaitingAck = false;
}

String getPendingCrashContextMsgId() {
  return String("crash-") + String(previousCrashContext.bootCount) + "-" + String(previousCrashContext.pc, HEX);
}

void handleCrashContextAck(const String &msgId) {
  if (!crashContextAvailable || msgId != getPendingCrashContextMsgId()) {
    return;
  }

  clearPreviousCrashContext();
  Serial.printf("CRASH: report acked| device: %s| msgId: %s\n", currentDeviceId.c_str(), msgId.c_str());
}

void sendPendingCrashContextIfDue(unsigned long now) {
  if (!crashContextAvailable || !mesh.isBridgeConnected()) {
    return;
  }

  if (lastCrashReportAttemptAt != 0 && now - lastCrashReportAttemptAt < CRASH_REPORT_RETRY_MS) {
    return;
  }

  lastCrashReportAttemptAt = now;

  String backtrace = buildCrashBacktraceString(previousCrashContext);
  String msgId = getPendingCrashContextMsgId();
  String json;
  json.reserve(560 + backtrace.length() + msgId.length());
  json += "{\"type\":\"crashContext\",\"did\":\"";
  json += currentDeviceId;
  json += "\",\"msgId\":\"";
  json += msgId;
  json += "\",\"b\":";
  json += bootCount;
  json += ",\"prevB\":";
  json += previousCrashContext.bootCount;
  json += ",\"rr\":";
  json += lastResetReason;
  json += ",\"upMs\":";
  json += previousCrashContext.uptimeMs;
  json += ",\"fh\":";
  json += previousCrashContext.freeHeap;
  json += ",\"mfh\":";
  json += previousCrashContext.minFreeHeap;
  json += ",\"core\":";
  json += previousCrashContext.core;
  json += ",\"pc\":";
  json += previousCrashContext.pc;
  json += ",\"bt\":\"";
  json += backtrace;
  json += "\",\"btCorrupt\":";
  json += previousCrashContext.backtraceCorrupt ? "true" : "false";
  json += ",\"btContinues\":";
  json += previousCrashContext.backtraceContinues ? "true" : "false";
  json += ",\"reason\":\"";
  json += previousCrashContext.reason;
  json += "\"}";

  mesh.sendToBridge(json);
  crashContextAwaitingAck = true;
  Serial.printf("CRASH: report sent| device: %s| msgId: %s| boot: %lu| prevBoot: %lu| awaitingAck: %s\n",
                currentDeviceId.c_str(),
                msgId.c_str(),
                static_cast<unsigned long>(bootCount),
                static_cast<unsigned long>(previousCrashContext.bootCount),
                crashContextAwaitingAck ? "true" : "false");
}
