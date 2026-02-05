# UPAWiFiConnectionManager

Robust WiFiManager wrapper for ESP32 with internet checking and non-blocking operation.

## Features

- Non-blocking WiFi connection management
- Automatic internet connectivity checking
- Configurable retry with exponential backoff
- Multiple timeout behaviors (portal, disconnect, offline)
- Comprehensive callback system
- Config portal for initial setup

## Installation

### Arduino IDE
1. Download this library as ZIP
2. Sketch → Include Library → Add .ZIP Library
3. Select the downloaded ZIP file

### PlatformIO
```ini
lib_deps =
    https://github.com/otgroup/UPAWiFiConnectionManager
```

## Quick Start

```cpp
#include <UPAWiFiConnectionManager.h>

UPAWiFiConnectionManager wifiManager;

void setup() {
  Serial.begin(115200);

  UPAWiFiConnectionManager::Config config;
  config.apName = "Device-Setup";
  config.infiniteRetry = true;

  wifiManager.onWiFiConnect([]() {
    Serial.println("WiFi Connected!");
  });

  wifiManager.begin(config);
}

void loop() {
  wifiManager.loop();
}
```

## Configuration

| Parameter | Default | Description |
|-----------|---------|-------------|
| `apName` | "Device-Setup" | Access point name for config portal |
| `apPassword` | "" | Access point password |
| `internetCheckUrl` | Google 204 | URL for internet check |
| `internetCheckIntervalMs` | 5000 | Interval between internet checks |
| `configPortalTimeoutSec` | 120 | Config portal timeout |
| `connectTimeoutSec` | 0 | WiFi connection timeout |
| `connectRetries` | 1 | Number of connection retries |
| `maxOfflineMsBeforeReset` | 900000 | Max offline time before action |
| `maxDisconnectMsBeforePortal` | 180000 | Max disconnect time before action |
| `enableConfigPortal` | false | Auto-enable config portal |
| `infiniteRetry` | true | Infinite retry mode |
| `retryIntervalMs` | 5000 | Initial retry interval |
| `maxRetryIntervalMs` | 30000 | Maximum retry interval |
| `portalStartTimeoutMs` | 5000 | Portal start timeout |
| `enableWatchdog` | false | Enable ESP32 watchdog |

## Behaviors

### PortalTimeoutBehavior
- `PORTAL_CLOSE_AND_RETRY` - Close portal and retry connection
- `PORTAL_REOPEN_LOOP` - Reopen portal continuously
- `PORTAL_RESET` - Reset ESP32
- `PORTAL_RETRY_ONLY` - Just retry connection

### DisconnectTimeoutAction
- `DISCONNECT_OPEN_PORTAL` - Open config portal
- `DISCONNECT_RETRY_ONLY` - Just retry connection
- `DISCONNECT_RESET` - Reset ESP32

### OfflineTimeoutAction
- `OFFLINE_RESET` - Reset ESP32
- `OFFLINE_OPEN_PORTAL` - Open config portal
- `OFFLINE_RETRY_ONLY` - Just retry connection

## Callbacks

```cpp
wifiManager.onWiFiConnect([]() { });
wifiManager.onWiFiDisconnect([]() { });
wifiManager.onInternetAvailable([]() { });
wifiManager.onInternetLost([]() { });
wifiManager.onConfigModeStart([](String ip) { });
wifiManager.onConfigModeEnd([]() { });
wifiManager.onConfigModeStartFailed([]() { });
wifiManager.onConfigModeTimeout([]() { });
```

## API Reference

### Methods

| Method | Description |
|--------|-------------|
| `begin(Config)` | Initialize with configuration |
| `loop()` | Main processing loop (call in loop()) |
| `startConfigPortal()` | Manually start config portal |
| `stopConfigPortal()` | Stop config portal |
| `resetSettings()` | Reset saved credentials and restart |
| `retryConnection()` | Manually retry connection |

### Status Getters

| Method | Returns | Description |
|--------|---------|-------------|
| `isWiFiConnected()` | bool | WiFi connection status |
| `isInternetConnected()` | bool | Internet availability |
| `isConfigPortalActive()` | bool | Config portal status |
| `getDeviceIP()` | String | Device IP address |
| `getSSID()` | String | Connected SSID |
| `getRSSI()` | int | Signal strength (dBm) |
| `getDisconnectReason()` | String | Last disconnect reason |

## Examples

- **BasicUsage** - Simple setup with serial commands
- **ConfigPortalOnly** - First-time device provisioning
- **CustomCallbacks** - Advanced usage with all callbacks and LED indicators
- **ProvisioningWithStorage** - Provisioning with NVS storage and credential callbacks
- **AutoStartPortalOnBegin** - Auto-start portal at boot
- **OnDemandPortal** - Start portal on serial command
- **InternetCheckCustom** - Custom internet check URL and interval
- **RetryBackoffDemo** - Retry with exponential backoff
- **PortalTimeoutActions** - Portal timeout action modes
- **WatchdogEnabled** - Enable watchdog in loop
- **ExtendedSerialCommands** - Expanded serial control commands

## Dependencies

- [WiFiManager](https://github.com/tzapu/WiFiManager) by tzapu

## License

MIT License - OT Group
