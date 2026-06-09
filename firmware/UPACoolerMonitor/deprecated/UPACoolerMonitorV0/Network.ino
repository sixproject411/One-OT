void wifiTask(void *parameter) {
  initWiFiManager();

  while (1) {
    wifiManager.loop();

    if (wifiManager.isWiFiConnected() && wifiManager.isInternetConnected()) {
      app.loop();
      setDeviceInfo();
      syncFirebase();
      startControlStream();
      processFirebaseResult();
      processFirestoreResult();
    }

    if (wifiManager.isInternetConnected() && !timeSyncRequested) {
      initTimeSync();
    }

    if (timeSyncRequested && !timeSynced && hasValidTime()) {
      timeSynced = true;
      Serial.println(F("Time: Synced"));
    }

    if (wifiManager.isWiFiConnected() && wifiManager.isInternetConnected() && historyPending && timeSynced && app.ready()) {
      if (sendHistoryEvent(historyPendingState)) {
        historyPending = false;
        historySent = true;
        Serial.println(F("Firebase: History event sent"));
      }
    }

    if (shouldReportMem && memReportLoopPrinted) {
      printMemStatus("WiFi");
      shouldReportMem = false;
      memReportLoopPrinted = false;
    }

    vTaskDelay(pdMS_TO_TICKS(WIFI_TASK_CYCLE_MS));
  }
}

void initWiFiManager() {
  wifiConfig.apName = WIFI_AP_NAME;
  wifiConfig.apPassword = WIFI_AP_PASSWORD;
  wifiConfig.internetCheckUrl = WIFI_INTERNET_CHECK_URL;
  wifiConfig.internetCheckIntervalMs = INTERNET_CHECK_INTERVAL;
  wifiConfig.configPortalTimeoutSec = WIFI_CONFIG_PORTAL_TIMEOUT;
  wifiConfig.maxOfflineMsBeforeReset = WIFI_MAX_OFFLINE_MS;
  wifiConfig.maxDisconnectMsBeforePortal = WIFI_MAX_DISCONNECT_MS;
  wifiConfig.enableWatchdog = false;
  wifiConfig.portalTimeoutAction = PORTAL_RETRY_ONLY;
  wifiConfig.disconnectTimeoutAction = DISCONNECT_RETRY_ONLY;
  wifiConfig.offlineTimeoutAction = OFFLINE_RETRY_ONLY;

  wifiManager.onWiFiConnect(handleWiFiConnect);
  wifiManager.onWiFiDisconnect(handleWiFiDisconnect);
  wifiManager.onInternetAvailable(handleInternetAvailable);
  wifiManager.onInternetLost(handleInternetLost);
  wifiManager.onConfigModeStart(handleConfigModeStart);
  wifiManager.onConfigModeEnd(handleConfigModeEnd);

  wifiManager.begin(wifiConfig);
}

void stopFirebaseClients() {
  aClient.stopAsync(true);
  controlStreamClient.stopAsync(true);
  controlStreamStarted = false;
  statusUpdatePending = false;
  controlUpdatePending = false;
  statusUpdateQueuedAt = 0;
  controlUpdateQueuedAt = 0;
}

void handleWiFiConnect() {
  Serial.print(F("WiFi: Connected | "));
  Serial.println(wifiManager.getDeviceIP());

  if (MDNS.begin(MDNS_HOSTNAME)) {
    MDNS.addService("http", MDNS_SERVICE_PROTOCOL, MDNS_PORT);
    Serial.print(F("mDNS: Started | http://"));
    Serial.print(MDNS_HOSTNAME);
    Serial.println(F(".local"));
  } else {
    Serial.println(F("mDNS: Start Failed"));
  }
}

void handleWiFiDisconnect() {
  Serial.println(F("WiFi: Disconnected"));
  MDNS.end();
  stopFirebaseClients();
}

void handleInternetAvailable() {
  Serial.println(F("Internet: AVAILABLE"));
  stopFirebaseClients();

  if (!firebaseInitialized) {
    initFirebase();
  }

  if (!timeSyncRequested) {
    initTimeSync();
  }
}

void handleInternetLost() {
  Serial.println(F("Internet: LOST"));
  stopFirebaseClients();
}

void handleConfigModeStart(String ip) {
  Serial.print(F("WiFi: Config Portal | "));
  Serial.println(ip);

  if (MDNS.begin(MDNS_HOSTNAME)) {
    MDNS.addService("http", MDNS_SERVICE_PROTOCOL, MDNS_PORT);
    Serial.print(F("mDNS: AP Started | http://"));
    Serial.print(MDNS_HOSTNAME);
    Serial.println(F(".local"));
  } else {
    Serial.println(F("mDNS: AP Start Failed"));
  }
}

void handleConfigModeEnd() {
  Serial.println(F("WiFi: Config Portal Closed"));
}

bool hasValidTime() {
  time_t now = time(nullptr);
  return now > MIN_VALID_EPOCH;
}

void initTimeSync() {
  if (timeSyncRequested) {
    return;
  }

  configTime(NTP_GMT_OFFSET_SEC, NTP_DAYLIGHT_OFFSET_SEC, NTP_SERVER);
  timeSyncRequested = true;
}
