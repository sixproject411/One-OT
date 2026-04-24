#include "UPAWiFiConnectionManager.h"

#if defined(ESP32)
#include <esp_task_wdt.h>
#endif

UPAWiFiConnectionManager::UPAWiFiConnectionManager() {}

void UPAWiFiConnectionManager::enableStorage(const char* nvsNamespace) {
#if defined(ESP32)
  if (_storageEnabled) {
    return;
  }
  if (nvsNamespace && nvsNamespace[0] != '\0') {
    _storageNamespace = nvsNamespace;
  }
  _prefs.begin(_storageNamespace.c_str(), false);
  _storageEnabled = true;
#else
  (void)nvsNamespace;
#endif
}

bool UPAWiFiConnectionManager::hasStoredCredentials() {
#if defined(ESP32)
  if (!_storageEnabled) {
    return false;
  }
  String ssid = _prefs.getString("ssid", "");
  String pass = _prefs.getString("pass", "");
  return ssid.length() > 0 && pass.length() > 0;
#else
  return false;
#endif
}

String UPAWiFiConnectionManager::loadStoredSSID() {
#if defined(ESP32)
  if (!_storageEnabled) {
    return "";
  }
  return _prefs.getString("ssid", "");
#else
  return "";
#endif
}

String UPAWiFiConnectionManager::loadStoredPassword() {
#if defined(ESP32)
  if (!_storageEnabled) {
    return "";
  }
  return _prefs.getString("pass", "");
#else
  return "";
#endif
}

bool UPAWiFiConnectionManager::isProvisioningRequested() {
#if defined(ESP32)
  if (!_storageEnabled) {
    return false;
  }
  return _prefs.getBool("prov", false);
#else
  return false;
#endif
}

void UPAWiFiConnectionManager::requestProvisioningRestart() {
#if defined(ESP32)
  if (_storageEnabled) {
    _prefs.putBool("prov", true);
  }
  ESP.restart();
#endif
}

void UPAWiFiConnectionManager::clearProvisioningFlag() {
#if defined(ESP32)
  if (!_storageEnabled) {
    return;
  }
  _prefs.putBool("prov", false);
#endif
}

void UPAWiFiConnectionManager::setRestartOnSave(bool enabled) {
#if defined(ESP32)
  _restartOnSave = enabled;
#else
  (void)enabled;
#endif
}

void UPAWiFiConnectionManager::begin(Config config) {
  _config = config;

  _setupWiFiEvents();

  if (_config.forceWiFiStaMode) {
    WiFi.mode(WIFI_STA);
  }

  _wm.setConfigPortalBlocking(false);
  _wm.setConfigPortalTimeout(_config.configPortalTimeoutSec);
  _wm.setConnectTimeout(_config.connectTimeoutSec);
  _wm.setConnectRetries(_config.connectRetries);
  _wm.setEnableConfigPortal(_config.enableConfigPortal);

  if (_config.maxRetryIntervalMs < _config.retryIntervalMs) {
    _config.maxRetryIntervalMs = _config.retryIntervalMs;
  }
  _retryIntervalMs = _config.retryIntervalMs;
  _lastRetryAttemptMs = 0;
  _portalStartPending = false;
  _portalStartRequestMs = 0;

  _wm.setAPCallback(std::bind(&UPAWiFiConnectionManager::_wmConfigModeCallback, this, std::placeholders::_1));
  _wm.setSaveConfigCallback(std::bind(&UPAWiFiConnectionManager::_wmSaveConfigCallback, this));
  _wm.setConfigPortalTimeoutCallback(std::bind(&UPAWiFiConnectionManager::_wmConfigPortalTimeoutCallback, this));

  if (_config.autoStartPortalOnBegin) {
    _portalStartRequested = true;
  }

  if (!_config.startPortalOnDemandOnly && _config.enableAutoConnect) {
    if (!_wm.autoConnect(_config.apName, _config.apPassword)) {
      if (!_wifiConnected) {
        _disconnectStartTime = millis();
      }
    }
  }
}

void UPAWiFiConnectionManager::loop() {
  if (!_config.startPortalOnDemandOnly || _portalStartPending || _configPortalActive || _wm.getConfigPortalActive()) {
    _wm.process();
  }

  if (_portalStartRequested) {
    _portalStartRequested = false;
    startConfigPortal();
  }

  if (_triggerPortalRestart) {
    _triggerPortalRestart = false;
    startConfigPortal();
  }

  if (_config.enableWatchdog) {
#if defined(ESP32)
    esp_task_wdt_reset();
#endif
  }

  bool demandOnly = _config.startPortalOnDemandOnly;

  if (_wifiConnected) {
    if (millis() - _lastInternetCheck >= _config.internetCheckIntervalMs) {
      _checkInternet();
      _lastInternetCheck = millis();
    }
    _disconnectStartTime = 0;
  } else {
    if (_internetConnected) {
      _internetConnected = false;
      if (_cbInternetLost) _cbInternetLost();
    }

    if (!demandOnly && _config.enableAutoRetry && !_configPortalActive && !_portalStartPending) {
      _scheduleRetry();
    }

    if (!demandOnly && !_config.infiniteRetry && !_configPortalActive && _disconnectStartTime > 0) {
      unsigned long disconnectedDuration = millis() - _disconnectStartTime;
      if (disconnectedDuration > _config.maxDisconnectMsBeforePortal) {
        switch (_config.disconnectTimeoutAction) {
          case DISCONNECT_OPEN_PORTAL:
            if (_config.startPortalOnDisconnect) startConfigPortal();
            break;
          case DISCONNECT_RETRY_ONLY:
            if (_config.enableAutoRetry) _scheduleRetry();
            break;
          case DISCONNECT_RESET:
            ESP.restart();
            break;
          default:
            break;
        }
        _disconnectStartTime = 0;
      }
    }
  }

  if (!demandOnly && _wifiConnected && !_internetConnected && !_configPortalActive) {
    if (_offlineStartTime == 0) {
      _offlineStartTime = millis();
    } else if (!_config.infiniteRetry && millis() - _offlineStartTime > _config.maxOfflineMsBeforeReset) {
      switch (_config.offlineTimeoutAction) {
        case OFFLINE_RESET:
          ESP.restart();
          break;
        case OFFLINE_OPEN_PORTAL:
          if (_config.startPortalOnOffline) startConfigPortal();
          break;
        case OFFLINE_RETRY_ONLY:
          if (_config.enableAutoRetry) _scheduleRetry();
          break;
        default:
          break;
      }
      _offlineStartTime = 0;
    }
  } else {
    _offlineStartTime = 0;
  }

  if (_portalStartPending) {
    if (_configPortalActive || _wm.getConfigPortalActive()) {
      _portalStartPending = false;
      _portalStartRequestMs = 0;
    } else if (_config.portalStartTimeoutMs > 0 && millis() - _portalStartRequestMs > _config.portalStartTimeoutMs) {
      _portalStartPending = false;
      _portalStartRequestMs = 0;
      if (_cbConfigModeStartFailed) _cbConfigModeStartFailed();
    }
  }
}

void UPAWiFiConnectionManager::setProvisioningMode(bool enabled) {
  _provisioningMode = enabled;
}

bool UPAWiFiConnectionManager::isProvisioningMode() const {
  return _provisioningMode;
}

void UPAWiFiConnectionManager::requestConfigPortalStart() {
  _portalStartRequested = true;
}

void UPAWiFiConnectionManager::startConfigPortal() {
  if (!_configPortalActive && !_portalStartPending) {
    _manualConfigTriggered = true;
    _portalStartPending = true;
    _portalStartRequestMs = millis();
    _wm.setConfigPortalTimeout(_config.configPortalTimeoutSec);
    _wm.startConfigPortal(_config.apName, _config.apPassword);
  }
}

void UPAWiFiConnectionManager::stopConfigPortal() {
  _wm.stopConfigPortal();
  _configPortalActive = false;
  _manualConfigTriggered = false;
  _triggerPortalRestart = false;
  _portalStartPending = false;
  _portalStartRequestMs = 0;
}

void UPAWiFiConnectionManager::resetSettings() {
  _wm.resetSettings();
  ESP.restart();
}

void UPAWiFiConnectionManager::retryConnection() {
  WiFi.reconnect();
}

bool UPAWiFiConnectionManager::isWiFiConnected() const {
  return _wifiConnected;
}

bool UPAWiFiConnectionManager::isInternetConnected() const {
  return _internetConnected;
}

bool UPAWiFiConnectionManager::isConfigPortalActive() const {
  return _configPortalActive;
}

String UPAWiFiConnectionManager::getDeviceIP() const {
  return WiFi.localIP().toString();
}

String UPAWiFiConnectionManager::getSSID() const {
  return WiFi.SSID();
}

String UPAWiFiConnectionManager::getConfiguredSSID() const {
  return _savedSsid;
}

String UPAWiFiConnectionManager::getConfiguredPassword() const {
  return _savedPass;
}

int UPAWiFiConnectionManager::getRSSI() const {
  return WiFi.RSSI();
}

String UPAWiFiConnectionManager::getDisconnectReason() const {
  return _lastDisconnectReasonStr;
}

void UPAWiFiConnectionManager::onWiFiConnect(ConnectionCallback cb) {
  _cbWiFiConnect = cb;
}

void UPAWiFiConnectionManager::onWiFiDisconnect(ConnectionCallback cb) {
  _cbWiFiDisconnect = cb;
}

void UPAWiFiConnectionManager::onInternetAvailable(ConnectionCallback cb) {
  _cbInternetAvailable = cb;
}

void UPAWiFiConnectionManager::onInternetLost(ConnectionCallback cb) {
  _cbInternetLost = cb;
}

void UPAWiFiConnectionManager::onConfigModeStart(ConfigModeCallback cb) {
  _cbConfigModeStart = cb;
}

void UPAWiFiConnectionManager::onConfigModeEnd(ConnectionCallback cb) {
  _cbConfigModeEnd = cb;
}

void UPAWiFiConnectionManager::onConfigModeStartFailed(ConnectionCallback cb) {
  _cbConfigModeStartFailed = cb;
}

void UPAWiFiConnectionManager::onConfigModeTimeout(ConnectionCallback cb) {
  _cbConfigModeTimeout = cb;
}

void UPAWiFiConnectionManager::onCredentialsSaved(CredentialsCallback cb) {
  _cbCredentialsSaved = cb;
}

void UPAWiFiConnectionManager::_setupWiFiEvents() {
  WiFi.onEvent(std::bind(&UPAWiFiConnectionManager::_handleWiFiEvent, this, std::placeholders::_1, std::placeholders::_2));
}

void UPAWiFiConnectionManager::_handleWiFiEvent(WiFiEvent_t event, WiFiEventInfo_t info) {
  switch (event) {
    case ARDUINO_EVENT_WIFI_STA_GOT_IP:
      _wifiConnected = true;
      _disconnectStartTime = 0;
      _resetRetry();
      if (_cbWiFiConnect) _cbWiFiConnect();
      break;
    case ARDUINO_EVENT_WIFI_STA_DISCONNECTED:
      _wifiConnected = false;
      _internetConnected = false;
      if (_disconnectStartTime == 0) _disconnectStartTime = millis();

      if (info.wifi_sta_disconnected.reason == WIFI_REASON_NO_AP_FOUND) {
        _lastDisconnectReasonStr = "NO_AP_FOUND";
      } else if (info.wifi_sta_disconnected.reason == WIFI_REASON_AUTH_FAIL) {
        _lastDisconnectReasonStr = "AUTH_FAIL";
      } else {
        _lastDisconnectReasonStr = String(info.wifi_sta_disconnected.reason);
      }

      if (_cbWiFiDisconnect) _cbWiFiDisconnect();
      if (_cbInternetLost) _cbInternetLost();
      break;
    default:
      break;
  }
}

void UPAWiFiConnectionManager::_checkInternet() {
  if (!_wifiConnected) return;

  HTTPClient http;
  http.setTimeout(5000);
  http.begin(_config.internetCheckUrl);
  int httpCode = http.GET();

  bool hasInternet = (httpCode == 204 || httpCode == 200);
  http.end();

  if (hasInternet && !_internetConnected) {
    _internetConnected = true;
    _resetRetry();
    if (_cbInternetAvailable) _cbInternetAvailable();
  } else if (!hasInternet && _internetConnected) {
    _internetConnected = false;
    if (_cbInternetLost) _cbInternetLost();
  }
}

void UPAWiFiConnectionManager::_wmConfigModeCallback(WiFiManager *myWiFiManager) {
  _configPortalActive = true;
  _portalStartPending = false;
  _portalStartRequestMs = 0;
  if (_cbConfigModeStart) _cbConfigModeStart(WiFi.softAPIP().toString());
}

void UPAWiFiConnectionManager::_wmSaveConfigCallback() {
  _configPortalActive = false;
  _manualConfigTriggered = false;
  _portalStartPending = false;
  _portalStartRequestMs = 0;
  _savedSsid = _wm.getWiFiSSID(true);
  _savedPass = _wm.getWiFiPass(true);

#if defined(ESP32)
  bool shouldRestart = false;
  if (_storageEnabled && _savedSsid.length() > 0) {
    _prefs.putString("ssid", _savedSsid);
    _prefs.putString("pass", _savedPass);
    _prefs.putBool("prov", false);
    shouldRestart = _restartOnSave;
  }
#endif

  if (_cbCredentialsSaved) _cbCredentialsSaved(_savedSsid, _savedPass);
  if (_cbConfigModeEnd) _cbConfigModeEnd();

#if defined(ESP32)
  if (shouldRestart) {
    delay(100);
    ESP.restart();
  }
#endif
}

void UPAWiFiConnectionManager::_wmConfigPortalTimeoutCallback() {
  _configPortalActive = false;
  if (_cbConfigModeTimeout) _cbConfigModeTimeout();

  if (_config.startPortalOnDemandOnly) {
    return;
  }

  if (_config.infiniteRetry) {
    if (_config.enableAutoRetry) _scheduleRetry();
    return;
  }

  switch (_config.portalTimeoutAction) {
    case PORTAL_REOPEN_LOOP:
      _triggerPortalRestart = true;
      break;
    case PORTAL_RESET:
      ESP.restart();
      break;
    case PORTAL_RETRY_ONLY:
    case PORTAL_CLOSE_AND_RETRY:
      if (_config.enableAutoRetry) _scheduleRetry();
      break;
    default:
      break;
  }
}

void UPAWiFiConnectionManager::_scheduleRetry() {
  if (!_config.enableAutoRetry) return;
  unsigned long now = millis();
  if (_lastRetryAttemptMs > 0 && now - _lastRetryAttemptMs < _retryIntervalMs) {
    return;
  }

  _lastRetryAttemptMs = now;
  retryConnection();

  if (_retryIntervalMs < _config.maxRetryIntervalMs) {
    unsigned long nextInterval = _retryIntervalMs * 2;
    if (nextInterval < _config.retryIntervalMs) {
      nextInterval = _config.retryIntervalMs;
    }
    if (nextInterval > _config.maxRetryIntervalMs) {
      nextInterval = _config.maxRetryIntervalMs;
    }
    _retryIntervalMs = nextInterval;
  }
}

void UPAWiFiConnectionManager::_resetRetry() {
  _retryIntervalMs = _config.retryIntervalMs;
  _lastRetryAttemptMs = 0;
}
