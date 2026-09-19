static bool hasStationConfig() {
  return stationSsid.length() > 0;
}

static bool hasFirebaseConfig() {
  return firebaseEmail.length() > 0 && firebasePassword.length() > 0;
}

static void shutdownFirebaseSession() {
  deinitializeApp(firebaseApp);
  firebaseClient.stopAsync(true);
  fbInitialized = false;
  reportedForConnection = false;
  reportedInFlight = false;
  latestInFlight = false;
  latestInFlightRevision = 0;
  latestPublishedRevision = 0;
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

bool isValidDeviceId(const String &value) {
  if (value.length() == 0 || value.length() > 64) return false;
  for (size_t i = 0; i < value.length(); i++) {
    const char c = value.charAt(i);
    if (c == '.' || c == '#' || c == '$' || c == '[' || c == ']' || c == '/' || isspace(c)) return false;
  }
  return true;
}

void initNetworkConfig() {
  powerPrefs.begin(CONFIG_NAMESPACE, false);
  stationSsid = powerPrefs.getString("ssid", DEFAULT_STATION_SSID);
  stationPassword = powerPrefs.getString("pass", DEFAULT_STATION_PASSWORD);
  deviceId = powerPrefs.getString("deviceId", DEFAULT_DEVICE_ID);
  firebaseEmail = powerPrefs.getString("fbEmail", DEFAULT_FIREBASE_EMAIL);
  firebasePassword = powerPrefs.getString("fbPass", DEFAULT_FIREBASE_PASSWORD);
  powerPrefs.end();

  WiFi.setAutoReconnect(false);
  WiFi.persistent(false);
  if (hasStationConfig()) {
    WiFi.begin(stationSsid.c_str(), stationPassword.c_str());
    nextWifiAttemptAt = millis() + WIFI_RECONNECT_INTERVAL_MS;
    wifiAttemptActive = true;
    Serial.printf("WiFi STA starting: %s\n", stationSsid.c_str());
  } else {
    Serial.println("WiFi STA disabled: configure SSID through local portal");
  }
}

static void serviceWiFi() {
  const unsigned long now = millis();
  const bool connected = WiFi.status() == WL_CONNECTED;

  if (connected) {
    if (!wifiWasConnected) {
      Serial.printf("WiFi connected: %s\n", WiFi.localIP().toString().c_str());
      sntp_set_time_sync_notification_cb(timeavailable);
      configTime(0, 0, "pool.ntp.org", "time.nist.gov");
      nextNtpAttemptAt = now;
      wifiAttemptActive = false;
    }
    wifiWasConnected = true;
    if (!timeReady && static_cast<long>(now - nextNtpAttemptAt) >= 0) {
      configTime(0, 0, "pool.ntp.org", "time.nist.gov");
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
  if (result.isError()) {
    Serial.printf("Firebase auth error: %s\n", result.error().message().c_str());
    shutdownFirebaseSession();
  }
}

static bool canEnqueueRtdb() {
  return fbInitialized && firebaseApp.ready() && WiFi.status() == WL_CONNECTED &&
         firebaseClient.taskCount() < FIREBASE_RTDB_QUEUE_THRESHOLD;
}

static void firebaseResult(AsyncResult &result) {
  const String uid = result.uid();
  const String sessionPrefix = String("powerReported-");
  const String latestPrefix = String("powerLatest-");
  if (uid.startsWith(sessionPrefix)) {
    if (uid.substring(sessionPrefix.length()).toInt() != static_cast<int>(firebaseSessionGeneration)) return;
    reportedInFlight = false;
    if (!result.isError()) reportedForConnection = true;
  }
  if (uid.startsWith(latestPrefix)) {
    if (uid.substring(latestPrefix.length()).toInt() != static_cast<int>(firebaseSessionGeneration)) return;
    latestInFlight = false;
    if (!result.isError() && latestRevision == latestInFlightRevision) {
      latestPublishedRevision = latestInFlightRevision;
    }
  }
  if (result.isError()) {
    Serial.printf("Firebase RTDB error: %s\n", result.error().message().c_str());
  }
}

static String latestPath(const char *leaf) {
  return String("/projects/power-monitoring/devices/") + deviceId + "/" + leaf;
}

static String buildFirebasePayload() {
  JsonDocument doc;
  buildReadingJson(doc);
  String payload;
  serializeJson(doc, payload);
  return payload;
}

static String buildReportedPayload() {
  JsonDocument doc;
  doc["meterFamily"] = PowerMeterProfile::METER_FAMILY;
  doc["firmware"] = "UPAPowerMonitorV1";
  JsonArray capabilities = doc["capabilities"].to<JsonArray>();
  capabilities.add("voltage");
  capabilities.add("current");
  capabilities.add("power");
  capabilities.add("energy");
  capabilities.add("frequency");
  capabilities.add("powerFactor");
  String payload;
  serializeJson(doc, payload);
  return payload;
}

static void initFirebase() {
  if (fbInitialized || !hasFirebaseConfig() || !timeReady || WiFi.status() != WL_CONNECTED) return;

  // Pilot transport only: production must replace this with CA validation.
  sslClient.setInsecure();
  firebaseSessionGeneration++;
  firebaseAuth = new UserAuth(FIREBASE_API_KEY, firebaseEmail, firebasePassword, FIREBASE_AUTH_EXPIRE_PERIOD);
  initializeApp(firebaseClient, firebaseApp, *firebaseAuth, authHandler, String("powerAuth-") + firebaseSessionGeneration);
  firebaseApp.getApp<RealtimeDatabase>(Database);
  Database.url(FIREBASE_DATABASE_URL);
  fbInitialized = true;
  Serial.println("Firebase initialized");
}

void handleFirebaseTasks() {
  if (WiFi.status() != WL_CONNECTED) {
    if (fbInitialized) firebaseClient.stopAsync(true);
    return;
  }

  initFirebase();
  if (!fbInitialized) return;
  firebaseApp.loop();
  if (!firebaseApp.ready() || !timeReady || lastReading.timestamp == 0 || !canEnqueueRtdb()) return;

  if (!reportedForConnection && !reportedInFlight) {
    reportedInFlight = true;
    Database.set<object_t>(firebaseClient, latestPath("reported"), object_t(buildReportedPayload()), firebaseResult, String("powerReported-") + firebaseSessionGeneration);
  }
  if (latestRevision != latestPublishedRevision && !latestInFlight) {
    const String payload = buildFirebasePayload();
    latestInFlightRevision = latestRevision;
    latestInFlight = true;
    Database.set<object_t>(firebaseClient, latestPath("latest"), object_t(payload), firebaseResult, String("powerLatest-") + firebaseSessionGeneration);
  }
}

void savePowerConfig(const String &ssid, const String &pass, const String &id, const String &email, const String &fbPass) {
  shutdownFirebaseSession();
  powerPrefs.begin(CONFIG_NAMESPACE, false);
  powerPrefs.putString("ssid", ssid);
  powerPrefs.putString("pass", pass);
  powerPrefs.putString("deviceId", id);
  powerPrefs.putString("fbEmail", email);
  powerPrefs.putString("fbPass", fbPass);
  powerPrefs.end();
  stationSsid = ssid;
  stationPassword = pass;
  deviceId = id;
  firebaseEmail = email;
  firebasePassword = fbPass;
  WiFi.disconnect(false, false);
  wifiWasConnected = false;
  timeReady = false;
  nextWifiAttemptAt = 0;
  Serial.println("Network config saved; reconnect scheduled");
}

void setPortalRequestFlag() {
  Serial.printf("Config portal: %s at %s\n", CONFIG_PORTAL_SSID, WiFi.softAPIP().toString().c_str());
}
