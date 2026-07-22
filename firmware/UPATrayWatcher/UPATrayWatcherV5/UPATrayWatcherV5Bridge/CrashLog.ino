static void copyCrashReason(char *target, size_t targetSize, const char *source) {
  if (targetSize == 0) {
    return;
  }

  size_t index = 0;
  if (source != nullptr) {
    for (; index + 1 < targetSize && source[index] != '\0'; index++) {
      target[index] = source[index];
    }
  }
  target[index] = '\0';
}

void handleArduinoPanic(arduino_panic_info_t *info, void *) {
  previousCrashContext.magic = CRASH_LOG_MAGIC;
  previousCrashContext.version = CRASH_LOG_VERSION;
  previousCrashContext.length = sizeof(CrashContext);
  previousCrashContext.bootCount = bridgeBootCount;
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
    for (uint8_t index = 0; index < count; index++) {
      previousCrashContext.backtrace[index] = info->backtrace[index];
    }
    copyCrashReason(previousCrashContext.reason, sizeof(previousCrashContext.reason), info->reason);
  } else {
    copyCrashReason(previousCrashContext.reason, sizeof(previousCrashContext.reason), "panic");
  }
}

static bool isCrashContextValid() {
  return previousCrashContext.magic == CRASH_LOG_MAGIC && previousCrashContext.version == CRASH_LOG_VERSION && previousCrashContext.length == sizeof(CrashContext);
}

void initCrashLog() {
  crashContextAvailable = isCrashContextValid();
  set_arduino_panic_handler(handleArduinoPanic, nullptr);
}

static String buildCrashBacktraceString() {
  String backtrace;
  backtrace.reserve(previousCrashContext.backtraceLen * 11);
  char addressBuffer[12];

  for (uint8_t index = 0; index < previousCrashContext.backtraceLen; index++) {
    if (index > 0) {
      backtrace += ' ';
    }
    snprintf(addressBuffer, sizeof(addressBuffer), "0x%08lx", static_cast<unsigned long>(previousCrashContext.backtrace[index]));
    backtrace += addressBuffer;
  }

  return backtrace;
}

void printBridgeResetReason() {
  Serial.printf("Reset: reason: %u\n", lastResetReason);
}

void printPreviousCrashContext() {
  if (!crashContextAvailable) {
    return;
  }

  String backtrace = buildCrashBacktraceString();
  Serial.printf("CRASH: bridge: %s| prevBoot: %lu| uptimeMs: %lu| core: %ld| pc: 0x%08lx| reason: %s| freeHeap: %lu| minFreeHeap: %lu| corrupt: %s| continues: %s\n",
                bridgeDevId.c_str(),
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
}

static void clearPreviousCrashContext() {
  previousCrashContext.magic = 0;
  crashContextAvailable = false;
}

void sendPendingCrashContextIfDue(unsigned long now) {
  if (!crashContextAvailable || (lastCrashReportAttemptAt != 0 && now - lastCrashReportAttemptAt < CRASH_REPORT_RETRY_MS)) {
    return;
  }

  lastCrashReportAttemptAt = now;
  String backtrace = buildCrashBacktraceString();
  if (!createBridgeCrashLogEntry(backtrace)) {
    return;
  }

  // Firestore client accepted request. Clear retained context to avoid duplicate documents.
  const uint32_t previousBootCount = previousCrashContext.bootCount;
  clearPreviousCrashContext();
  Serial.printf("CRASH: report queued| bridge: %s| boot: %lu| prevBoot: %lu\n", bridgeDevId.c_str(), bridgeBootCount, previousBootCount);
}
