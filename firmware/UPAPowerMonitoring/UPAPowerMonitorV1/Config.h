#ifndef UPA_POWER_MONITOR_V1_CONFIG_H
#define UPA_POWER_MONITOR_V1_CONFIG_H

#include <Arduino.h>

// PM5330 documentation uses 1-based register numbers. Modbus wire addresses
// below are documentation addresses minus one.
constexpr uint8_t MODBUS_SLAVE_ID = 1;
constexpr uint32_t MODBUS_BAUD = 19200;
// TEST ONLY: ESP32 Dev Module klasik + MAX485 eksternal.
// Production S3: TX=17, RX=18, DE/RE=-1.
constexpr int RS485_TX_PIN = 25;
constexpr int RS485_RX_PIN = 32;
constexpr int RS485_DE_RE_PIN = 33;

constexpr uint32_t POLL_INTERVAL_MS = 10000UL;
constexpr uint32_t SERIAL_BAUD = 115200;

constexpr char AP_SSID[] = "UPA-PowerMonitor";
constexpr char AP_PASSWORD[] = "upa-power-local";
const IPAddress AP_IP(192, 168, 4, 1);
const IPAddress AP_GATEWAY(192, 168, 4, 1);
const IPAddress AP_SUBNET(255, 255, 255, 0);

enum class EnergyRegisterMode : uint8_t {
  Disabled,
  PM53Float32,
};

// PM53 energy address is retained as configurable because meter firmware and
// enabled feature sets can reject this register even when instantaneous data works.
// Keep disabled until the exact PM5330 firmware/register-list revision is
// confirmed. Energy layouts differ between PM5000 firmware generations.
constexpr EnergyRegisterMode ENERGY_REGISTER_MODE = EnergyRegisterMode::Disabled;
constexpr uint16_t ENERGY_REGISTER_DOC_ADDRESS = 2700;

constexpr uint16_t VOLTAGE_DOC_ADDRESS = 3026;       // Voltage L-L average
constexpr uint16_t CURRENT_DOC_ADDRESS = 3010;       // Current average
constexpr uint16_t POWER_DOC_ADDRESS = 3060;         // Active power total
constexpr uint16_t POWER_FACTOR_DOC_ADDRESS = 3084;  // Total power factor
constexpr uint16_t FREQUENCY_DOC_ADDRESS = 3110;     // Frequency

constexpr uint16_t docToWireAddress(uint16_t documentationAddress) {
  return documentationAddress - 1;
}

#endif
