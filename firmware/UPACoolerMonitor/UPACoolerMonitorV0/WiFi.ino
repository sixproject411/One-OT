void wifiTask(void *parameter) {
  initWiFi();

  while (1) {
    wm.process();

    if (millis() - lastWiFiCheck >= WIFI_STATUS_CHECK_INTERVAL) {
      lastWiFiCheck = millis();
      checkConnectivity();
    }

    if (millis() - lastInternetCheck >= INTERNET_CHECK_INTERVAL) {
      lastInternetCheck = millis();
      checkInternetConnection();
    }

    if (millis() - lastFirebaseReachCheckMs >= FIREBASE_REACH_CHECK_INTERVAL_MS) {
      lastFirebaseReachCheckMs = millis();
      checkFirebaseReachability();
    }

    if (wifiConnected && internetConnected) {
      app.loop();
      setDeviceInfo();
      syncFirebase();
      startControlStream();
      processFirebaseResult();
      processFirestoreResult();
    }

    if (internetConnected && !timeSyncRequested) {
      initTimeSync();
    }

    if (timeSyncRequested && !timeSynced && hasValidTime()) {
      timeSynced = true;
      Serial.println(F("Time: Synced"));
    }

    if (wifiConnected && internetConnected && historyPending && timeSynced && app.ready()) {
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

void initWiFi() {
  WiFi.mode(WIFI_STA);

  wm.setConfigPortalBlocking(false);
  wm.setConfigPortalTimeout(WIFI_CONFIG_PORTAL_TIMEOUT);
  wm.setAPCallback(configModeCallback);
  wm.setSaveConfigCallback(saveConfigCallback);
  wm.setConfigPortalTimeoutCallback(configPortalTimeoutCallback);

  if (wm.autoConnect(WIFI_AP_NAME, WIFI_AP_PASSWORD)) {
    wifiConnected = true;
    Serial.print(F("WiFi: Connected | "));
    Serial.println(WiFi.localIP());

    if (MDNS.begin(MDNS_HOSTNAME)) {
      MDNS.addService("http", MDNS_SERVICE_PROTOCOL, MDNS_PORT);
      Serial.print(F("mDNS: Started | http://"));
      Serial.print(MDNS_HOSTNAME);
      Serial.println(F(".local"));
    } else {
      Serial.println(F("mDNS: Start Failed"));
    }
  } else {
    wifiConfigMode = true;
    Serial.println(F("WiFi: Config Portal Active"));
    logWiFiFailureReason("Connect failed");
  }
}

void logWiFiFailureReason(const char *context) {
  unsigned long now = millis();
  uint8_t reason = wm.getLastConxResult();
  if (reason != lastWiFiReason || now - lastWiFiReasonLogMs >= WIFI_REASON_LOG_INTERVAL_MS) {
    Serial.print(F("WiFi: "));
    Serial.print(context);
    Serial.print(F(" | status: "));
    Serial.print(wm.getWLStatusString(WiFi.status()));
    Serial.print(F(" | reason: "));
    Serial.println(wm.getWLStatusString(reason));
    lastWiFiReason = reason;
    lastWiFiReasonLogMs = now;
  }
}

void checkConnectivity() {
  bool currentWiFiStatus = (WiFi.status() == WL_CONNECTED);

  if (wifiConnected && !currentWiFiStatus) {
    wifiConnected = false;
    internetConnected = false;
    Serial.println(F("WiFi: Disconnected from Router"));
    logWiFiFailureReason("Disconnected");
  } else if (!wifiConnected && currentWiFiStatus) {
    wifiConnected = true;
    wifiConfigMode = false;
    Serial.print(F("WiFi: Connected to Router | "));
    Serial.println(WiFi.localIP());
  }

  if (!wifiConnected && !wifiConfigMode) {
    if (millis() - lastReconnectAttempt >= WIFI_RECONNECT_INTERVAL) {
      if (WiFi.status() == WL_DISCONNECTED || WiFi.status() == WL_NO_SSID_AVAIL) {
        lastReconnectAttempt = millis();
        attemptReconnect();
      }
    }
  }

  bool isOnline = wifiConnected && internetConnected;

  if (!isOnline) {
    if (offlineStartTime == 0) {
      offlineStartTime = millis();
      Serial.println(F("Connectivity: OFFLINE"));
    } else if (millis() - offlineStartTime >= WIFI_MAX_OFFLINE_MS) {
      Serial.println(F("Connectivity: Offline timeout, restarting..."));
      delay(RESTART_DELAY_MS);
      ESP.restart();
    }
  } else {
    if (offlineStartTime > 0) {
      Serial.println(F("Connectivity: ONLINE"));
      offlineStartTime = 0;
    }
  }
}

void checkInternetConnection() {
  if (!wifiConnected) {
    if (internetConnected) {
      internetConnected = false;
      wasInternetConnected = false;
    }
    lastInternetCheckMs = millis();
    lastInternetLatencyMs = 0;
    lastInternetCheckOk = false;
    lastInternetFailReason = "";
    return;
  }

  unsigned long startMs = millis();
  WiFiClient client;
  bool hasInternet = false;
  IPAddress resolvedIp;
  String failReason = "";

  bool dnsOk = WiFi.hostByName(INTERNET_CHECK_HOSTNAME, resolvedIp);
  if (!dnsOk) {
    failReason = "DNS_FAIL";
  } else if (!client.connect(INTERNET_CHECK_HOSTNAME, INTERNET_CHECK_PORT, INTERNET_CHECK_TIMEOUT)) {
    failReason = "CONNECT_FAIL";
  } else {
    client.print(String("GET ") + INTERNET_CHECK_PATH + " HTTP/1.1\r\n" + "Host: " + INTERNET_CHECK_HOSTNAME + "\r\n" + "Connection: close\r\n\r\n");

    unsigned long waitStartMs = millis();
    while (client.connected() && !client.available() && millis() - waitStartMs < INTERNET_CHECK_TIMEOUT) {
      delay(10);
    }

    if (!client.available()) {
      failReason = "TIMEOUT";
    } else {
      String statusLine = client.readStringUntil('\n');
      if (statusLine.startsWith("HTTP/1.1 ")) {
        int code = statusLine.substring(9, 12).toInt();
        if (code == INTERNET_CHECK_EXPECTED_CODE) {
          hasInternet = true;
        } else {
          failReason = "HTTP_" + String(code);
        }
      } else {
        failReason = "HTTP_BAD";
      }
    }
    client.stop();
  }

  lastInternetLatencyMs = millis() - startMs;
  lastInternetCheckMs = millis();
  lastInternetCheckOk = hasInternet;

  if (!hasInternet) {
    if (failReason.length() == 0) {
      failReason = "UNKNOWN";
    }
    if (failReason != lastInternetFailReason || millis() - lastInternetReasonLogMs >= INTERNET_REASON_LOG_INTERVAL_MS) {
      Serial.print(F("Internet: CHECK FAIL | "));
      Serial.println(failReason);
      lastInternetFailReason = failReason;
      lastInternetReasonLogMs = millis();
    }
  } else {
    lastInternetFailReason = "";
  }

  if (internetConnected && !hasInternet) {
    internetConnected = false;
    Serial.println(F("Internet: LOST"));
  } else if (!internetConnected && hasInternet) {
    internetConnected = true;
    Serial.println(F("Internet: AVAILABLE"));

    aClient.stopAsync(true);
    controlStreamClient.stopAsync(true);
    statusUpdatePending = false;
    controlUpdatePending = false;
    statusUpdateQueuedAt = 0;
    controlUpdateQueuedAt = 0;

    if (!firebaseInitialized) {
      initFirebase();
    }
    initTimeSync();
    wasInternetConnected = true;
  }
}

void checkFirebaseReachability() {
  bool reachable = false;
  IPAddress resolvedIp;

  if (wifiConnected && internetConnected) {
    reachable = WiFi.hostByName(FIREBASE_DATABASE_HOST, resolvedIp);
  }

  firebaseReachable = reachable;

  unsigned long now = millis();
  if (firebaseReachable != lastFirebaseReachable || now - lastFirebaseReachLogMs >= FIREBASE_REACH_LOG_INTERVAL_MS) {
    Serial.print(F("Firebase: Host "));
    Serial.println(firebaseReachable ? F("REACHABLE") : F("UNREACHABLE"));
    lastFirebaseReachable = firebaseReachable;
    lastFirebaseReachLogMs = now;
  }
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

void attemptReconnect() {
  unsigned long now = millis();
  if (now - lastReconnectLogMs >= WIFI_RECONNECT_LOG_INTERVAL_MS) {
    logWiFiFailureReason("Reconnect attempt");
    lastReconnectLogMs = now;
  }
  WiFi.reconnect();
}

bool isWiFiConnected() {
  return wifiConnected;
}

int getWiFiRSSI() {
  return wifiConnected ? WiFi.RSSI() : 0;
}

String getDeviceIP() {
  return wifiConnected ? WiFi.localIP().toString() : "0.0.0.0";
}

void resetWiFiSettings() {
  Serial.println(F("WiFi: Resetting..."));
  wm.resetSettings();
  delay(RESTART_DELAY_MS);
  ESP.restart();
}

void configModeCallback(WiFiManager *myWiFiManager) {
  wifiConfigMode = true;
  Serial.print(F("WiFi: AP Mode | "));
  Serial.println(WiFi.softAPIP());

  if (MDNS.begin(MDNS_HOSTNAME)) {
    MDNS.addService("http", MDNS_SERVICE_PROTOCOL, MDNS_PORT);
    Serial.print(F("mDNS: AP Started | http://"));
    Serial.print(MDNS_HOSTNAME);
    Serial.println(F(".local"));
  } else {
    Serial.println(F("mDNS: AP Start Failed"));
  }
}

void saveConfigCallback() {
  Serial.println(F("WiFi: Saved | Restarting..."));
  delay(RESTART_DELAY_MS);
  ESP.restart();
}

void configPortalTimeoutCallback() {
  wifiConfigMode = false;
  Serial.println(F("WiFi: Config Portal Timeout"));
}

void printWiFiInfo() {
  Serial.print(F("WiFi: "));
  Serial.println(wifiConnected ? F("Connected") : F("Disconnected"));

  if (wifiConnected) {
    Serial.print(F("IP: "));
    Serial.print(WiFi.localIP());
    Serial.print(F(" | RSSI: "));
    Serial.print(WiFi.RSSI());
    Serial.println(F(" dBm"));
  }

  Serial.print(F("Device: "));
  Serial.print(DEVICE_NAME);
  Serial.print(F(" | "));
  Serial.println(DEVICE_LOCATION);
}
