void ARDUINO_ISR_ATTR onSecondaryWatchdogTimer() {
  if (secondaryWatchdogHeartbeat == secondaryWatchdogLastHeartbeat) {
    if (secondaryWatchdogMissCount < SECONDARY_WATCHDOG_MAX_MISSES) {
      secondaryWatchdogMissCount++;
    }

    if (secondaryWatchdogMissCount >= SECONDARY_WATCHDOG_MAX_MISSES) {
      esp_restart();
    }

    return;
  }

  secondaryWatchdogLastHeartbeat = secondaryWatchdogHeartbeat;
  secondaryWatchdogMissCount = 0;
}

void feedWatchdogs() {
  secondaryWatchdogHeartbeat++;
  esp_task_wdt_reset();
}

void initTaskWatchdog() {
  esp_task_wdt_config_t taskWatchdogConfig = {};
  taskWatchdogConfig.timeout_ms = TASK_WATCHDOG_TIMEOUT_MS;
  taskWatchdogConfig.idle_core_mask = 0;
  taskWatchdogConfig.trigger_panic = true;

  const esp_err_t initResult = esp_task_wdt_init(&taskWatchdogConfig);

  if (initResult == ESP_ERR_INVALID_STATE) {
    esp_task_wdt_reconfigure(&taskWatchdogConfig);
  }

  esp_task_wdt_add(NULL);
}

void initInterruptWatchdogCheck() {
#if defined(CONFIG_ESP_INT_WDT) && !CONFIG_ESP_INT_WDT
  Serial.println("IWDT disabled by core config");
#endif
}

void initSecondaryWatchdog() {
  secondaryWatchdogTimer = timerBegin(SECONDARY_WATCHDOG_TIMER_HZ);

  if (secondaryWatchdogTimer == nullptr) {
    return;
  }

  timerAttachInterrupt(secondaryWatchdogTimer, &onSecondaryWatchdogTimer);
  timerAlarm(secondaryWatchdogTimer, SECONDARY_WATCHDOG_CHECK_US, true, 0);
}

void initWatchdogs() {
  initInterruptWatchdogCheck();
  initTaskWatchdog();
  initSecondaryWatchdog();
  feedWatchdogs();
}
