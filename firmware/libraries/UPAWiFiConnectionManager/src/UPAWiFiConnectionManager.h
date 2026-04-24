#ifndef WIFI_CONNECTION_MANAGER_H
#define WIFI_CONNECTION_MANAGER_H

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiManager.h>
#include <HTTPClient.h>
#include <functional>

#if defined(ESP32)
#include <Preferences.h>
#endif

typedef std::function<void()> ConnectionCallback;
typedef std::function<void(String)> ConfigModeCallback;
typedef std::function<void(const String&, const String&)> CredentialsCallback;

enum PortalTimeoutBehavior {
  PORTAL_CLOSE_AND_RETRY,
  PORTAL_REOPEN_LOOP,
  PORTAL_RESET,
  PORTAL_RETRY_ONLY
};

enum DisconnectTimeoutAction {
  DISCONNECT_OPEN_PORTAL,
  DISCONNECT_RETRY_ONLY,
  DISCONNECT_RESET
};

enum OfflineTimeoutAction {
  OFFLINE_RESET,
  OFFLINE_OPEN_PORTAL,
  OFFLINE_RETRY_ONLY
};

class UPAWiFiConnectionManager {
public:
  struct Config {
    const char* apName = "Device-Setup";
    const char* apPassword = "";
    const char* internetCheckUrl = "http://connectivitycheck.gstatic.com/generate_204";
    unsigned long internetCheckIntervalMs = 5000;
    unsigned long configPortalTimeoutSec = 120;
    unsigned long connectTimeoutSec = 0;
    uint8_t connectRetries = 1;
    unsigned long maxOfflineMsBeforeReset = 900000;
    unsigned long maxDisconnectMsBeforePortal = 180000;
    bool enableConfigPortal = false;
    bool infiniteRetry = true;
    unsigned long retryIntervalMs = 5000;
    unsigned long maxRetryIntervalMs = 30000;
    unsigned long portalStartTimeoutMs = 5000;
    bool enableWatchdog = false;
    bool forceWiFiStaMode = true;
    bool enableAutoRetry = true;
    bool enableAutoConnect = true;
    bool startPortalOnDisconnect = true;
    bool startPortalOnOffline = true;
    bool startPortalOnDemandOnly = false;
    bool autoStartPortalOnBegin = false;
    PortalTimeoutBehavior portalTimeoutAction = PORTAL_RETRY_ONLY;
    DisconnectTimeoutAction disconnectTimeoutAction = DISCONNECT_RETRY_ONLY;
    OfflineTimeoutAction offlineTimeoutAction = OFFLINE_RETRY_ONLY;
  };

  UPAWiFiConnectionManager();

  void begin(Config config);
  void loop();

  void setProvisioningMode(bool enabled);
  bool isProvisioningMode() const;
  void requestConfigPortalStart();

  void startConfigPortal();
  void stopConfigPortal();
  void resetSettings();
  void retryConnection();

  void enableStorage(const char* nvsNamespace = "upa");
  bool hasStoredCredentials();
  String loadStoredSSID();
  String loadStoredPassword();
  bool isProvisioningRequested();
  void requestProvisioningRestart();
  void clearProvisioningFlag();
  void setRestartOnSave(bool enabled);

  bool isWiFiConnected() const;
  bool isInternetConnected() const;
  bool isConfigPortalActive() const;
  String getDeviceIP() const;
  String getSSID() const;
  String getConfiguredSSID() const;
  String getConfiguredPassword() const;
  int getRSSI() const;
  String getDisconnectReason() const;

  void onWiFiConnect(ConnectionCallback cb);
  void onWiFiDisconnect(ConnectionCallback cb);
  void onInternetAvailable(ConnectionCallback cb);
  void onInternetLost(ConnectionCallback cb);
  void onConfigModeStart(ConfigModeCallback cb);
  void onConfigModeEnd(ConnectionCallback cb);
  void onConfigModeStartFailed(ConnectionCallback cb);
  void onConfigModeTimeout(ConnectionCallback cb);
  void onCredentialsSaved(CredentialsCallback cb);

private:
  Config _config;
  WiFiManager _wm;

  volatile bool _wifiConnected = false;
  bool _internetConnected = false;
  bool _configPortalActive = false;
  bool _manualConfigTriggered = false;
  bool _triggerPortalRestart = false;
  bool _portalStartPending = false;
  bool _provisioningMode = false;
  bool _portalStartRequested = false;

  unsigned long _lastInternetCheck = 0;
  unsigned long _disconnectStartTime = 0;
  unsigned long _offlineStartTime = 0;
  unsigned long _lastRetryAttemptMs = 0;
  unsigned long _retryIntervalMs = 5000;
  unsigned long _portalStartRequestMs = 0;
  String _lastDisconnectReasonStr = "None";
  String _savedSsid;
  String _savedPass;

#if defined(ESP32)
  Preferences _prefs;
  bool _storageEnabled = false;
  bool _restartOnSave = true;
  String _storageNamespace = "upa";
#endif

  ConnectionCallback _cbWiFiConnect = nullptr;
  ConnectionCallback _cbWiFiDisconnect = nullptr;
  ConnectionCallback _cbInternetAvailable = nullptr;
  ConnectionCallback _cbInternetLost = nullptr;
  ConfigModeCallback _cbConfigModeStart = nullptr;
  ConnectionCallback _cbConfigModeEnd = nullptr;
  ConnectionCallback _cbConfigModeStartFailed = nullptr;
  ConnectionCallback _cbConfigModeTimeout = nullptr;
  CredentialsCallback _cbCredentialsSaved = nullptr;

  void _setupWiFiEvents();
  void _checkInternet();
  void _handleWiFiEvent(WiFiEvent_t event, WiFiEventInfo_t info);
  void _scheduleRetry();
  void _resetRetry();

  void _wmConfigModeCallback(WiFiManager* myWiFiManager);
  void _wmSaveConfigCallback();
  void _wmConfigPortalTimeoutCallback();
};

#endif
