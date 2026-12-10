#ifndef UPA_POWER_MONITOR_V1_CONFIG_H
#define UPA_POWER_MONITOR_V1_CONFIG_H

#include <Arduino.h>

// Meter documentation uses 1-based register numbers. Modbus wire addresses
// are documentation addresses minus one.
enum class EnergyRegisterMode : uint8_t {
  Disabled,
  Float32,
};

#define UPA_PM_PROFILE_PM5330 5330
#define UPA_PM_PROFILE_PM5500 5500

#define UPA_PM_READING_MODE_REAL 1
#define UPA_PM_READING_MODE_DUMMY 2

#ifndef UPA_POWER_DIAGNOSTICS
#define UPA_POWER_DIAGNOSTICS 3
#endif

#ifndef UPA_PM_READING_MODE
#define UPA_PM_READING_MODE UPA_PM_READING_MODE_REAL
#endif

#if (UPA_PM_READING_MODE != UPA_PM_READING_MODE_REAL) \
  && (UPA_PM_READING_MODE != UPA_PM_READING_MODE_DUMMY)
#error "Unsupported UPA_PM_READING_MODE"
#endif

#ifndef UPA_PM_PROFILE
#define UPA_PM_PROFILE UPA_PM_PROFILE_PM5330
#endif

#include "PM5330Config.h"
#include "PM5500Config.h"

struct MeterRegisterProfile {
  const char *meterModel;
  const char *meterFamily;
  uint16_t voltageDocAddress;
  uint16_t currentDocAddress;
  uint16_t powerDocAddress;
  uint16_t powerFactorDocAddress;
  uint16_t frequencyDocAddress;
  EnergyRegisterMode energyMode;
  uint16_t energyDocAddress;
};

constexpr MeterRegisterProfile PM5330_METER_PROFILE = {
  "PM5330",
  PM5330Profile::METER_FAMILY,
  PM5330Profile::VOLTAGE_DOC_ADDRESS,
  PM5330Profile::CURRENT_DOC_ADDRESS,
  PM5330Profile::POWER_DOC_ADDRESS,
  PM5330Profile::POWER_FACTOR_DOC_ADDRESS,
  PM5330Profile::FREQUENCY_DOC_ADDRESS,
  PM5330Profile::ENERGY_MODE,
  PM5330Profile::ENERGY_DOC_ADDRESS,
};
constexpr MeterRegisterProfile PM5500_METER_PROFILE = {
  "PM5500",
  PM5500Profile::METER_FAMILY,
  PM5500Profile::VOLTAGE_DOC_ADDRESS,
  PM5500Profile::CURRENT_DOC_ADDRESS,
  PM5500Profile::POWER_DOC_ADDRESS,
  PM5500Profile::POWER_FACTOR_DOC_ADDRESS,
  PM5500Profile::FREQUENCY_DOC_ADDRESS,
  PM5500Profile::ENERGY_MODE,
  PM5500Profile::ENERGY_DOC_ADDRESS,
};

inline const MeterRegisterProfile &meterRegisterProfile(const String &meterProfile) {
  return meterProfile == "PM5330" ? PM5330_METER_PROFILE : PM5500_METER_PROFILE;
}

#if UPA_PM_PROFILE == UPA_PM_PROFILE_PM5330
constexpr uint8_t MODBUS_SLAVE_ID = PM5330Profile::SLAVE_ID;
constexpr uint32_t MODBUS_BAUD = PM5330Profile::BAUD;
constexpr uint32_t MODBUS_SERIAL_CONFIG = PM5330Profile::SERIAL_CONFIG;
#elif UPA_PM_PROFILE == UPA_PM_PROFILE_PM5500
constexpr uint8_t MODBUS_SLAVE_ID = PM5500Profile::SLAVE_ID;
constexpr uint32_t MODBUS_BAUD = PM5500Profile::BAUD;
constexpr uint32_t MODBUS_SERIAL_CONFIG = PM5500Profile::SERIAL_CONFIG;
#else
#error "Unsupported UPA_PM_PROFILE"
#endif
constexpr uint8_t MAX_MODBUS_SLAVES = 3;
constexpr uint32_t INTER_SLAVE_GAP_MS = 60UL;
constexpr uint32_t DEFAULT_POLL_INTERVAL_MS = 10000UL;
constexpr uint32_t CONTROL_POLL_INTERVAL_MS = 5000UL;
#if defined(UPA_PM_RELEASE_BUILD) && !defined(UPA_PM_FIRMWARE_VERSION)
#error "Release build requires -DUPA_PM_FIRMWARE_VERSION=\"X.Y.Z\""
#endif
#if defined(UPA_PM_RELEASE_BUILD) && UPA_PM_READING_MODE == UPA_PM_READING_MODE_DUMMY
#error "Release build cannot use dummy PM readings"
#endif
#ifndef UPA_PM_FIRMWARE_VERSION
// Bench default is allowed. Preprocessor cannot validate string contents, so
// release builds halt during setup when override is not exact X.Y.Z semver.
#define UPA_PM_FIRMWARE_VERSION "1.1.4"
#endif
constexpr char FIRMWARE_VERSION[] = UPA_PM_FIRMWARE_VERSION;
constexpr char FIRMWARE_SCHEMA_VERSION[] = "1";
constexpr char FIRMWARE_OTA_PREFIX[] = "firmware/power-monitoring/UPAPowerMonitorV1/";
// Supabase Storage public bucket; must keep the trailing slash.
constexpr char FIRMWARE_OTA_BASE_URL[] = "https://fjvkmjruopflbeshmwam.supabase.co/storage/v1/object/public/firmware/";
constexpr uint32_t FIRMWARE_OTA_MAX_BYTES = 5UL * 1024UL * 1024UL;

struct RuntimePowerConfig {
  String meterProfile;
  uint8_t modbusSlaveId;
  uint32_t baudRate;
  uint32_t serialConfig;
  uint32_t pollIntervalMs;
};

inline uint32_t serialConfigFromName(const String &name) {
  if (name == "8N1") return SERIAL_8N1;
  if (name == "8E1") return SERIAL_8E1;
  return 0;
}

inline const char *serialConfigName(uint32_t config) {
  return config == SERIAL_8N1 ? "8N1" : "8E1";
}
// TEST ONLY: ESP32 Dev Module klasik + MAX485 eksternal.
// Production S3: TX=17, RX=18, DE/RE=-1.
constexpr int RS485_TX_PIN = 25;
constexpr int RS485_RX_PIN = 32;
constexpr int RS485_DE_RE_PIN = 33;

constexpr uint32_t SERIAL_BAUD = 115200;
constexpr uint32_t WIFI_RECONNECT_INTERVAL_MS = 30000UL;
constexpr uint32_t WIFI_CONNECT_TIMEOUT_MS = 15000UL;
constexpr uint32_t NTP_RETRY_INTERVAL_MS = 30000UL;
constexpr uint32_t FIREBASE_RTDB_QUEUE_THRESHOLD = 4;
constexpr uint32_t FIREBASE_FIRESTORE_QUEUE_THRESHOLD = 2;
constexpr uint32_t FIREBASE_AUTH_EXPIRE_PERIOD = 3000UL;
constexpr uint32_t CONFIG_PORTAL_TIMEOUT_MS = 5UL * 60UL * 1000UL;
constexpr uint32_t CONFIG_BUTTON_PORTAL_HOLD_MS = 5000UL;
constexpr uint32_t CONFIG_BUTTON_ERASE_HOLD_MS = 10000UL;

constexpr char CONFIG_NAMESPACE[] = "power-cfg";
// constexpr char DEFAULT_STATION_SSID[] = "TEKNIK RND";
// constexpr char DEFAULT_STATION_PASSWORD[] = "11223344";
constexpr char DEFAULT_STATION_SSID[] = "TEKNIK_SHIFT_1";
constexpr char DEFAULT_STATION_PASSWORD[] = "teknikshift1";
#if __has_include("LocalUnitConfig.h")
#include "LocalUnitConfig.h"
#endif
#ifndef UPA_PM_UNIT_NUMBER
#define UPA_PM_UNIT_NUMBER 1
#endif
#if UPA_PM_UNIT_NUMBER == 1
constexpr char DEFAULT_DEVICE_ID[] = "UPA-PWR-001";
#elif UPA_PM_UNIT_NUMBER == 2
constexpr char DEFAULT_DEVICE_ID[] = "UPA-PWR-002";
#elif UPA_PM_UNIT_NUMBER == 3
constexpr char DEFAULT_DEVICE_ID[] = "UPA-PWR-003";
#elif UPA_PM_UNIT_NUMBER == 4
constexpr char DEFAULT_DEVICE_ID[] = "UPA-PWR-004";
#elif UPA_PM_UNIT_NUMBER == 5
constexpr char DEFAULT_DEVICE_ID[] = "UPA-PWR-005";
#elif UPA_PM_UNIT_NUMBER == 6
constexpr char DEFAULT_DEVICE_ID[] = "UPA-PWR-006";
#elif UPA_PM_UNIT_NUMBER == 7
constexpr char DEFAULT_DEVICE_ID[] = "UPA-PWR-007";
#elif UPA_PM_UNIT_NUMBER == 8
constexpr char DEFAULT_DEVICE_ID[] = "UPA-PWR-008";
#else
#error "Unsupported UPA_PM_UNIT_NUMBER (supported: 1..8)"
#endif
extern char DEVICE_ID[24];
constexpr char FIREBASE_PROJECT_ID[] = "one-ot";
// Set pilot credentials at build time or via gitignored LocalPilotSecrets.h. Never commit real credentials.
#if __has_include("LocalPilotSecrets.h")
#include "LocalPilotSecrets.h"
#endif
#ifndef UPA_PM_PILOT_EMAIL
#define UPA_PM_PILOT_EMAIL "CHANGE_ME@example.com"
#endif
#ifndef UPA_PM_PILOT_PASSWORD
#define UPA_PM_PILOT_PASSWORD "CHANGE_ME"
#endif
constexpr char FIREBASE_PILOT_EMAIL[] = UPA_PM_PILOT_EMAIL;
constexpr char FIREBASE_PILOT_PASSWORD[] = UPA_PM_PILOT_PASSWORD;
constexpr char FIREBASE_API_KEY[] = "AIzaSyBseuhhwZR7RpR4VJ238dmpI_0G5BxsgOM";
constexpr char FIREBASE_DATABASE_URL[] = "https://one-ot-default-rtdb.asia-southeast1.firebasedatabase.app/";
constexpr char CONFIG_PORTAL_AP_SSID_PREFIX[] = "UPA-Config-Power";

constexpr int CONFIG_BUTTON_PIN = 4;
constexpr int CONFIG_LED_PIN = 27;
constexpr char AP_PASSWORD[] = "";
const IPAddress AP_IP(192, 168, 4, 1);
const IPAddress AP_GATEWAY(192, 168, 4, 1);
const IPAddress AP_SUBNET(255, 255, 255, 0);

constexpr uint16_t docToWireAddress(uint16_t documentationAddress) {
  return documentationAddress - 1;
}

#endif
