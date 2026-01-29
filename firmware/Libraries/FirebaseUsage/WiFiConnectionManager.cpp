#include "WiFiConnectionManager.h"

#if defined(ESP32)
#include <esp_task_wdt.h>
#endif

WiFiConnectionManager::WiFiConnectionManager() {}

void WiFiConnectionManager::begin(Config config) {
  _config = config;

  _setupWiFiEvents();

  WiFi.mode(WIFI_STA);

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

  _wm.setAPCallback(std::bind(&WiFiConnectionManager::_wmConfigModeCallback, this, std::placeholders::_1));
  _wm.setSaveConfigCallback(std::bind(&WiFiConnectionManager::_wmSaveConfigCallback, this));
  _wm.setConfigPortalTimeoutCallback(std::bind(&WiFiConnectionManager::_wmConfigPortalTimeoutCallback, this));

  if (!_wm.autoConnect(_config.apName, _config.apPassword)) {
    if (!_wifiConnected) {
      _disconnectStartTime = millis();
    }
  }
}

void WiFiConnectionManager::loop() {
  _wm.process();

  if (_triggerPortalRestart) {
    _triggerPortalRestart = false;
    startConfigPortal();
  }

  if (_config.enableWatchdog) {
#if defined(ESP32)
    esp_task_wdt_reset();
#endif
  }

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

    if (!_configPortalActive && !_portalStartPending) {
      _scheduleRetry();
    }

    if (!_config.infiniteRetry && !_configPortalActive && _disconnectStartTime > 0) {
      unsigned long disconnectedDuration = millis() - _disconnectStartTime;
      if (disconnectedDuration > _config.maxDisconnectMsBeforePortal) {
        switch (_config.disconnectTimeoutAction) {
          case DISCONNECT_OPEN_PORTAL:
            startConfigPortal();
            break;
          case DISCONNECT_RETRY_ONLY:
            _scheduleRetry();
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

  if (_wifiConnected && !_internetConnected && !_configPortalActive) {
    if (_offlineStartTime == 0) {
      _offlineStartTime = millis();
    } else if (!_config.infiniteRetry && millis() - _offlineStartTime > _config.maxOfflineMsBeforeReset) {
      switch (_config.offlineTimeoutAction) {
        case OFFLINE_RESET:
          ESP.restart();
          break;
        case OFFLINE_OPEN_PORTAL:
          startConfigPortal();
          break;
        case OFFLINE_RETRY_ONLY:
          _scheduleRetry();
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

void WiFiConnectionManager::startConfigPortal() {
  if (!_configPortalActive && !_portalStartPending) {
    _manualConfigTriggered = true;
    _portalStartPending = true;
    _portalStartRequestMs = millis();
    _wm.setConfigPortalTimeout(_config.configPortalTimeoutSec);
    _wm.startConfigPortal(_config.apName, _config.apPassword);
  }
}

void WiFiConnectionManager::stopConfigPortal() {
  _wm.stopConfigPortal();
  _configPortalActive = false;
  _manualConfigTriggered = false;
  _triggerPortalRestart = false;
  _portalStartPending = false;
  _portalStartRequestMs = 0;
}

void WiFiConnectionManager::resetSettings() {
  _wm.resetSettings();
  ESP.restart();
}

void WiFiConnectionManager::retryConnection() {
  WiFi.reconnect();
}

bool WiFiConnectionManager::isWiFiConnected() const {
  return _wifiConnected;
}

bool WiFiConnectionManager::isInternetConnected() const {
  return _internetConnected;
}

bool WiFiConnectionManager::isConfigPortalActive() const {
  return _configPortalActive;
}

String WiFiConnectionManager::getDeviceIP() const {
  return WiFi.localIP().toString();
}

String WiFiConnectionManager::getSSID() const {
  return WiFi.SSID();
}

int WiFiConnectionManager::getRSSI() const {
  return WiFi.RSSI();
}

String WiFiConnectionManager::getDisconnectReason() const {
  return _lastDisconnectReasonStr;
}

void WiFiConnectionManager::onWiFiConnect(ConnectionCallback cb) {
  _cbWiFiConnect = cb;
}

void WiFiConnectionManager::onWiFiDisconnect(ConnectionCallback cb) {
  _cbWiFiDisconnect = cb;
}

void WiFiConnectionManager::onInternetAvailable(ConnectionCallback cb) {
  _cbInternetAvailable = cb;
}

void WiFiConnectionManager::onInternetLost(ConnectionCallback cb) {
  _cbInternetLost = cb;
}

void WiFiConnectionManager::onConfigModeStart(ConfigModeCallback cb) {
  _cbConfigModeStart = cb;
}

void WiFiConnectionManager::onConfigModeEnd(ConnectionCallback cb) {
  _cbConfigModeEnd = cb;
}

void WiFiConnectionManager::onConfigModeStartFailed(ConnectionCallback cb) {
  _cbConfigModeStartFailed = cb;
}

void WiFiConnectionManager::onConfigModeTimeout(ConnectionCallback cb) {
  _cbConfigModeTimeout = cb;
}

void WiFiConnectionManager::_setupWiFiEvents() {
  WiFi.onEvent(std::bind(&WiFiConnectionManager::_handleWiFiEvent, this, std::placeholders::_1, std::placeholders::_2));
}

void WiFiConnectionManager::_handleWiFiEvent(WiFiEvent_t event, WiFiEventInfo_t info) {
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

void WiFiConnectionManager::_checkInternet() {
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

void WiFiConnectionManager::_wmConfigModeCallback(WiFiManager *myWiFiManager) {
  _configPortalActive = true;
  _portalStartPending = false;
  _portalStartRequestMs = 0;
  if (_cbConfigModeStart) _cbConfigModeStart(WiFi.softAPIP().toString());
}

void WiFiConnectionManager::_wmSaveConfigCallback() {
  _configPortalActive = false;
  _manualConfigTriggered = false;
  _portalStartPending = false;
  _portalStartRequestMs = 0;
  if (_cbConfigModeEnd) _cbConfigModeEnd();
}

void WiFiConnectionManager::_wmConfigPortalTimeoutCallback() {
  _configPortalActive = false;
  if (_cbConfigModeTimeout) _cbConfigModeTimeout();
  if (_config.infiniteRetry) {
    _scheduleRetry();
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
      _scheduleRetry();
      break;
    default:
      break;
  }
}

void WiFiConnectionManager::_scheduleRetry() {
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

void WiFiConnectionManager::_resetRetry() {
  _retryIntervalMs = _config.retryIntervalMs;
  _lastRetryAttemptMs = 0;
}
