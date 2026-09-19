#ifndef UPA_POWER_MONITOR_PM5500_CONFIG_H
#define UPA_POWER_MONITOR_PM5500_CONFIG_H

namespace PowerMeterProfile {

static constexpr char NAME[] = "PowerLogic PM5500";
static constexpr char METER_FAMILY[] = "PM55XX";
constexpr uint8_t SLAVE_ID = 1;
constexpr uint32_t BAUD = 19200;
constexpr uint32_t SERIAL_CONFIG = SERIAL_8E1;

// Schneider documentation addresses are one-based; Config.h converts them
// to zero-based Modbus wire addresses.
constexpr uint16_t VOLTAGE_DOC_ADDRESS = 3036;      // Vavg, L-N average
constexpr uint16_t CURRENT_DOC_ADDRESS = 3010;      // Iavg
constexpr uint16_t POWER_DOC_ADDRESS = 3060;        // Ptot, kW
constexpr uint16_t POWER_FACTOR_DOC_ADDRESS = 3084; // 4Q_FP_PF
constexpr uint16_t FREQUENCY_DOC_ADDRESS = 3110;
constexpr uint16_t ENERGY_DOC_ADDRESS = 2700;       // E Del, Float32 kWh

constexpr EnergyRegisterMode ENERGY_MODE = EnergyRegisterMode::Float32;

}  // namespace PowerMeterProfile

#endif
