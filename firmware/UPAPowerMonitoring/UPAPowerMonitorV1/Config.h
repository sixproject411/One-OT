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

#ifndef UPA_PM_PROFILE
#define UPA_PM_PROFILE UPA_PM_PROFILE_PM5500
#endif

#if UPA_PM_PROFILE == UPA_PM_PROFILE_PM5330
#include "PM5330Config.h"
#elif UPA_PM_PROFILE == UPA_PM_PROFILE_PM5500
#include "PM5500Config.h"
#else
#error "Unsupported UPA_PM_PROFILE"
#endif

constexpr uint8_t MODBUS_SLAVE_ID = PowerMeterProfile::SLAVE_ID;
constexpr uint32_t MODBUS_BAUD = PowerMeterProfile::BAUD;
constexpr uint32_t MODBUS_SERIAL_CONFIG = PowerMeterProfile::SERIAL_CONFIG;
// TEST ONLY: ESP32 Dev Module klasik + MAX485 eksternal.
// Production S3: TX=17, RX=18, DE/RE=-1.
constexpr int RS485_TX_PIN = 25;
constexpr int RS485_RX_PIN = 32;
constexpr int RS485_DE_RE_PIN = 33;

constexpr uint32_t POLL_INTERVAL_MS = 10000UL;
constexpr uint32_t SERIAL_BAUD = 115200;
constexpr uint32_t WIFI_RECONNECT_INTERVAL_MS = 30000UL;
constexpr uint32_t WIFI_CONNECT_TIMEOUT_MS = 15000UL;
constexpr uint32_t NTP_RETRY_INTERVAL_MS = 30000UL;
constexpr uint32_t FIREBASE_RTDB_QUEUE_THRESHOLD = 4;
constexpr uint32_t FIREBASE_AUTH_EXPIRE_PERIOD = 3000UL;

constexpr char CONFIG_NAMESPACE[] = "power-cfg";
constexpr char DEFAULT_STATION_SSID[] = "";
constexpr char DEFAULT_STATION_PASSWORD[] = "";
constexpr char DEFAULT_DEVICE_ID[] = "power-monitor-1";
constexpr char DEFAULT_FIREBASE_EMAIL[] = "";
constexpr char DEFAULT_FIREBASE_PASSWORD[] = "";
constexpr char FIREBASE_API_KEY[] = "AIzaSyBGAUAiNODhjm1AG9uH6Motf8nhS3Ohha0";
constexpr char FIREBASE_DATABASE_URL[] = "https://ot-upa-insight-default-rtdb.firebaseio.com/";
constexpr char CONFIG_PORTAL_SSID[] = "UPA-PowerMonitor-Config";

constexpr char AP_SSID[] = "UPA-PowerMonitor-Config";
constexpr char AP_PASSWORD[] = "upa-power";
const IPAddress AP_IP(192, 168, 4, 1);
const IPAddress AP_GATEWAY(192, 168, 4, 1);
const IPAddress AP_SUBNET(255, 255, 255, 0);

constexpr EnergyRegisterMode ENERGY_REGISTER_MODE = PowerMeterProfile::ENERGY_MODE;
constexpr uint16_t ENERGY_REGISTER_DOC_ADDRESS = PowerMeterProfile::ENERGY_DOC_ADDRESS;

constexpr uint16_t VOLTAGE_DOC_ADDRESS = PowerMeterProfile::VOLTAGE_DOC_ADDRESS;
constexpr uint16_t CURRENT_DOC_ADDRESS = PowerMeterProfile::CURRENT_DOC_ADDRESS;
constexpr uint16_t POWER_DOC_ADDRESS = PowerMeterProfile::POWER_DOC_ADDRESS;
constexpr uint16_t POWER_FACTOR_DOC_ADDRESS = PowerMeterProfile::POWER_FACTOR_DOC_ADDRESS;
constexpr uint16_t FREQUENCY_DOC_ADDRESS = PowerMeterProfile::FREQUENCY_DOC_ADDRESS;

constexpr uint16_t docToWireAddress(uint16_t documentationAddress) {
  return documentationAddress - 1;
}

#endif
