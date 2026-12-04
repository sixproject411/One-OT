static unsigned long latestInFlightStartedAt = 0;
static unsigned long reportedInFlightStartedAt = 0;
static unsigned long lastDeliveryActivityAt = 0;
static uint8_t consecutiveStallRecoveries = 0;
static constexpr unsigned long FIREBASE_INFLIGHT_TIMEOUT_MS = 45000UL;
static constexpr unsigned long FIREBASE_STALL_RECOVERY_MS = 120000UL;

static bool hasStationConfig() {
  return stationSsid.length() > 0;
}

static bool hasFirebaseConfig() {
  return strlen(FIREBASE_PILOT_EMAIL) > 0 && strlen(FIREBASE_PILOT_PASSWORD) > 0;
}

static void shutdownFirebaseSession() {
  otaOnFirebaseSessionShutdown();
  firebaseSessionGeneration++;
  firebaseClient.stopAsync(true);
  deinitializeApp(firebaseApp);
  fbInitialized = false;
  firebaseReadyLogged = false;
  reportedForConnection = false;
  reportedInFlight = false;
  latestInFlight = false;
  latestInFlightStartedAt = 0;
  reportedInFlightStartedAt = 0;
  latestDeliveryHealthy = false;
  controlRequestInFlight = false;
  controlStatusInFlight = false;
  otaInProgress = false;
  otaStatusInFlight = false;
  latestInFlightRevision = 0;
  latestPublishedRevision = 0;
  diagnosticsOnFirebaseSessionShutdown();
  powerHistoryOnFirebaseSessionShutdown();
  powerDailyHistoryOnFirebaseSessionShutdown();
  if (firebaseAuth != nullptr) {
    delete firebaseAuth;
    firebaseAuth = nullptr;
  }
}

void timeavailable(struct timeval *timeValue) {
  (void)timeValue;
  ntpSynced = true;
  Serial.println("NTP synchronized");
}

static void configureFactoryTimezone() {
  // Keep UTC output paths/timestamps based on gmtime_r; localtime_r is used
  // only for factory-day metadata and daily snapshot gating.
  setenv("TZ", "WIB-7", 1);
  tzset();
}

void initNetworkConfig() {
  powerPrefs.begin(CONFIG_NAMESPACE, false);
  stationSsid = powerPrefs.getString("ssid", DEFAULT_STATION_SSID);
  stationPassword = powerPrefs.getString("pass", DEFAULT_STATION_PASSWORD);
  const bool portalRequested = powerPrefs.getBool("portal", false);
  // Remove credentials and identity persisted by pre-pilot firmware.
  powerPrefs.remove("deviceId");
  powerPrefs.remove("fbEmail");
  powerPrefs.remove("fbPass");
  powerPrefs.end();

  WiFi.setAutoReconnect(false);
  WiFi.persistent(false);
  WiFi.setSleep(false);
  if (portalRequested || !hasStationConfig()) {
    startConfigPortal();
  } else {
    WiFi.mode(WIFI_STA);
    WiFi.begin(stationSsid.c_str(), stationPassword.c_str());
    nextWifiAttemptAt = millis() + WIFI_RECONNECT_INTERVAL_MS;
    wifiAttemptActive = true;
    Serial.printf("WiFi STA starting: %s\n", stationSsid.c_str());
  }
}

static void serviceWiFi() {
  const unsigned long now = millis();
  const bool connected = WiFi.status() == WL_CONNECTED;

  if (connected) {
    if (!wifiWasConnected) {
      Serial.printf("WiFi connected: %s\n", WiFi.localIP().toString().c_str());
      lastDeliveryActivityAt = now;
      consecutiveStallRecoveries = 0;
      sntp_set_time_sync_notification_cb(timeavailable);
      configTime(0, 0, "pool.ntp.org", "time.nist.gov");
      configureFactoryTimezone();
      nextNtpAttemptAt = now;
      wifiAttemptActive = false;
    }
    wifiWasConnected = true;
    if (!timeReady && static_cast<long>(now - nextNtpAttemptAt) >= 0) {
      configTime(0, 0, "pool.ntp.org", "time.nist.gov");
      configureFactoryTimezone();
      nextNtpAttemptAt = now + NTP_RETRY_INTERVAL_MS;
    }
    timeReady = ntpSynced && time(nullptr) > 1700000000;
    return;
  }

  if (wifiWasConnected) {
    Serial.println("WiFi disconnected");
    wifiWasConnected = false;
    timeReady = false;
    ntpSynced = false;
    shutdownFirebaseSession();
  }

  const bool connectTimedOut = wifiAttemptActive && now - (nextWifiAttemptAt - WIFI_RECONNECT_INTERVAL_MS) >= WIFI_CONNECT_TIMEOUT_MS;
  const bool connectionFailed = WiFi.status() == WL_CONNECT_FAILED || WiFi.status() == WL_NO_SSID_AVAIL;
  if (hasStationConfig() && (!wifiAttemptActive || connectTimedOut || connectionFailed) && static_cast<long>(now - nextWifiAttemptAt) >= 0) {
    WiFi.begin(stationSsid.c_str(), stationPassword.c_str());
    nextWifiAttemptAt = now + WIFI_RECONNECT_INTERVAL_MS;
    wifiAttemptActive = true;
  }
}

void serviceNetwork() {
  if (portalMode) return;
  serviceWiFi();
}

uint64_t epochMillis() {
  if (!timeReady) return 0;
  struct timeval tv;
  gettimeofday(&tv, nullptr);
  return static_cast<uint64_t>(tv.tv_sec) * 1000ULL + static_cast<uint64_t>(tv.tv_usec / 1000);
}

static void authHandler(AsyncResult &result) {
  const String uid = result.uid();
  const String authPrefix = String("powerAuth-");
  if (!uid.startsWith(authPrefix) || uid.substring(authPrefix.length()).toInt() != static_cast<int>(firebaseSessionGeneration)) return;
  if (!result.isResult()) return;
  if (result.isError()) {
    Serial.printf("Firebase auth error: %s\n", result.error().message().c_str());
    shutdownFirebaseSession();
  }
}

static bool canEnqueueRtdb() {
  return fbInitialized && firebaseApp.ready() && WiFi.status() == WL_CONNECTED && firebaseClient.taskCount() < FIREBASE_RTDB_QUEUE_THRESHOLD;
}

static void firebaseResult(AsyncResult &result) {
  if (!result.isResult()) return;

  const String uid = result.uid();
  const String sessionPrefix = String("powerReported-");
  const String latestPrefix = String("powerLatest-");
  if (uid.startsWith(sessionPrefix)) {
    if (uid.substring(sessionPrefix.length()).toInt() != static_cast<int>(firebaseSessionGeneration)) return;
    if (result.isError()) {
      reportedInFlight = false;
      reportedInFlightStartedAt = 0;
      Serial.printf("Firebase reported error: %s\n", result.error().message().c_str());
      return;
    }
    if (!result.available()) return;
    reportedInFlight = false;
    reportedInFlightStartedAt = 0;
    reportedForConnection = true;
    Serial.println("Firebase reported sent");
    return;
  }
  if (uid.startsWith(latestPrefix)) {
    if (uid.substring(latestPrefix.length()).toInt() != static_cast<int>(firebaseSessionGeneration)) return;
    if (result.isError()) {
      latestInFlight = false;
      latestInFlightStartedAt = 0;
      latestDeliveryHealthy = false;
      Serial.printf("Firebase latest error: %s\n", result.error().message().c_str());
      return;
    }
    if (!result.available()) return;
    latestInFlight = false;
    latestInFlightStartedAt = 0;
    lastDeliveryActivityAt = millis();
    consecutiveStallRecoveries = 0;
    if (latestRevision == latestInFlightRevision) latestPublishedRevision = latestInFlightRevision;
    if (!latestDeliveryHealthy) {
      Serial.printf("Firebase latest sent: revision=%lu\n", static_cast<unsigned long>(latestInFlightRevision));
      latestDeliveryHealthy = true;
    }
    return;
  }
  if (result.isError()) {
    Serial.printf("Firebase RTDB error: %s\n", result.error().message().c_str());
  }
}

static String latestPath(const char *leaf) {
  return String("/projects/power-monitoring/devices/") + DEVICE_ID + "/" + leaf;
}

static String buildFirebasePayload() {
  JsonDocument doc;
  doc["deviceId"] = DEVICE_ID;
  buildReadingJson(doc);
  String payload;
  serializeJson(doc, payload);
  return payload;
}

static String buildReportedPayload() {
  JsonDocument doc;
  const MeterRegisterProfile &profile = meterRegisterProfile(runtimePowerConfig.meterProfile);
  doc["meterFamily"] = profile.meterFamily;
  doc["meterModel"] = profile.meterModel;
  doc["firmwareVersion"] = FIRMWARE_VERSION;
  doc["schemaVersion"] = FIRMWARE_SCHEMA_VERSION;
  doc["deviceId"] = DEVICE_ID;
  doc["firmware"] = "UPAPowerMonitorV1";
  JsonArray capabilities = doc["capabilities"].to<JsonArray>();
  capabilities.add("voltage");
  capabilities.add("current");
  capabilities.add("power");
  capabilities.add("energy");
  capabilities.add("frequency");
  capabilities.add("powerFactor");
  const bool otaReady = hasOtaCapablePartition();
  doc["otaReady"] = otaReady;
  if (otaReady) capabilities.add("ota");
  String payload;
  serializeJson(doc, payload);
  return payload;
}

static void initFirebase() {
  if (fbInitialized || !hasFirebaseConfig() || !timeReady || WiFi.status() != WL_CONNECTED) return;

  // Pilot transport only: production must replace this with CA validation.
  sslClient.setInsecure();
  firebaseSessionGeneration++;
  firebaseAuth = new UserAuth(FIREBASE_API_KEY, FIREBASE_PILOT_EMAIL, FIREBASE_PILOT_PASSWORD, FIREBASE_AUTH_EXPIRE_PERIOD);
  const String authUid = String("powerAuth-") + String(firebaseSessionGeneration);
  initializeApp(firebaseClient, firebaseApp, getAuth(*firebaseAuth), authHandler, authUid);
  firebaseApp.getApp<RealtimeDatabase>(Database);
  firebaseApp.getApp<Firestore::Documents>(FirestoreDocs);
  Database.url(FIREBASE_DATABASE_URL);
  fbInitialized = true;
  Serial.println("Firebase initialized");
}

static bool serviceFirebaseWatchdog() {
  if (otaInProgress || portalMode || WiFi.status() != WL_CONNECTED) return false;
  const unsigned long now = millis();

  if ((latestInFlight && latestInFlightStartedAt != 0 && now - latestInFlightStartedAt >= FIREBASE_INFLIGHT_TIMEOUT_MS)
      || (reportedInFlight && reportedInFlightStartedAt != 0 && now - reportedInFlightStartedAt >= FIREBASE_INFLIGHT_TIMEOUT_MS)) {
    Serial.println("Firebase in-flight timeout; resetting session");
    shutdownFirebaseSession();
    return true;
  }

  if (lastDeliveryActivityAt != 0 && now - lastDeliveryActivityAt >= FIREBASE_STALL_RECOVERY_MS) {
    lastDeliveryActivityAt = now;
    consecutiveStallRecoveries++;
    if (consecutiveStallRecoveries >= 5) {
      Serial.println("Firebase delivery stalled too long; scheduling reboot");
      diagnosticsNoteRestart("net-watchdog");
      scheduleRestart(500UL);
      return true;
    }
    if (consecutiveStallRecoveries == 3) {
      Serial.println("Firebase stalled; forcing WiFi reconnect");
      shutdownFirebaseSession();
      WiFi.disconnect(false, false);
      wifiWasConnected = false;
      wifiAttemptActive = false;
      timeReady = false;
      ntpSynced = false;
      nextWifiAttemptAt = now + 2000UL;
      return true;
    }
    Serial.printf("Firebase delivery stalled (%u/5); resetting session\n", static_cast<unsigned int>(consecutiveStallRecoveries));
    shutdownFirebaseSession();
    return true;
  }
  return false;
}

void handleFirebaseTasks() {
  if (portalMode) return;

  if (WiFi.status() != WL_CONNECTED) {
    if (fbInitialized) firebaseClient.stopAsync(true);
    return;
  }

  if (serviceFirebaseWatchdog()) return;

  diagnosticsCheckpoint("firebase-init");
  initFirebase();
  if (!fbInitialized) return;
  diagnosticsCheckpoint("firebase-loop");
  firebaseApp.loop();
  if (!firebaseApp.ready() || !timeReady) return;
  if (!firebaseReadyLogged) {
    Serial.println("Firebase ready");
    firebaseReadyLogged = true;
  }
  diagnosticsCheckpoint("firebase-diagnostics");
  serviceDiagnosticsHistory();
  diagnosticsCheckpoint("firebase-history");
  servicePowerHistory();
  servicePowerDailyHistory();
  diagnosticsCheckpoint("firebase-ota");
  serviceOtaRetry();
  diagnosticsCheckpoint("firebase-control");
  serviceRemoteControl();
  diagnosticsCheckpoint("firebase-status");
  serviceOtaStatus();
  if (lastReading.timestamp == 0 || !canEnqueueRtdb()) return;

  if (!reportedForConnection && !reportedInFlight) {
    reportedInFlight = true;
    reportedInFlightStartedAt = millis();
    Database.set<object_t>(firebaseClient, latestPath("reported"), object_t(buildReportedPayload()), firebaseResult, String("powerReported-") + firebaseSessionGeneration);
  }
  if (latestRevision != latestPublishedRevision && !latestInFlight) {
    const String payload = buildFirebasePayload();
    latestInFlightRevision = latestRevision;
    latestInFlight = true;
    latestInFlightStartedAt = millis();
    Database.set<object_t>(firebaseClient, latestPath("latest"), object_t(payload), firebaseResult, String("powerLatest-") + firebaseSessionGeneration);
  }
}

void savePowerConfig(const String &ssid, const String &pass) {
  powerPrefs.begin(CONFIG_NAMESPACE, false);
  powerPrefs.putString("ssid", ssid);
  powerPrefs.putString("pass", pass);
  powerPrefs.remove("portal");
  powerPrefs.end();
  stationSsid = ssid;
  stationPassword = pass;
  Serial.println("WiFi config saved; reboot scheduled");
}

void clearStationConfig() {
  powerPrefs.begin(CONFIG_NAMESPACE, false);
  powerPrefs.remove("ssid");
  powerPrefs.remove("pass");
  powerPrefs.putBool("portal", true);
  powerPrefs.end();
  stationSsid = "";
  stationPassword = "";
}

void scheduleRestart(unsigned long delayMs) {
  diagnosticsNoteRestart("scheduled");
  restartPending = true;
  restartAt = millis() + delayMs;
}

void startConfigPortal() {
  portalMode = true;
  portalStartedAt = millis();
  const String apSsid = String(CONFIG_PORTAL_AP_SSID_PREFIX) + "-" + DEVICE_ID;
  WiFi.mode(WIFI_AP);
  WiFi.softAPConfig(AP_IP, AP_GATEWAY, AP_SUBNET);
  if (strlen(AP_PASSWORD) == 0) {
    WiFi.softAP(apSsid.c_str());
  } else {
    WiFi.softAP(apSsid.c_str(), AP_PASSWORD);
  }
  digitalWrite(CONFIG_LED_PIN, HIGH);
  Serial.printf("Config portal: %s at %s\n", apSsid.c_str(), WiFi.softAPIP().toString().c_str());
}

void serviceConfigButton() {
  const bool pressed = digitalRead(CONFIG_BUTTON_PIN) == LOW;
  if (pressed && !configButtonPressed) {
    configButtonPressed = true;
    configButtonPressedAt = millis();
    return;
  }
  if (pressed || !configButtonPressed) return;

  const unsigned long heldMs = millis() - configButtonPressedAt;
  configButtonPressed = false;
  if (heldMs >= CONFIG_BUTTON_ERASE_HOLD_MS) {
    clearStationConfig();
    Serial.println("WiFi credentials cleared; starting config portal");
    scheduleRestart(0);
  } else if (heldMs >= CONFIG_BUTTON_PORTAL_HOLD_MS) {
    powerPrefs.begin(CONFIG_NAMESPACE, false);
    powerPrefs.putBool("portal", true);
    powerPrefs.end();
    Serial.println("Config portal requested");
    scheduleRestart(0);
  }
}
