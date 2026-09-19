#ifndef UPA_POWER_MONITOR_PM5330_CONFIG_H
#define UPA_POWER_MONITOR_PM5330_CONFIG_H

namespace PowerMeterProfile {

static constexpr char NAME[] = "PowerLogic PM5330";
static constexpr char METER_FAMILY[] = "PM53XX";
constexpr uint8_t SLAVE_ID = 1;
constexpr uint32_t BAUD = 19200;
constexpr uint32_t SERIAL_CONFIG = SERIAL_8E1;

// PM5330 display target uses Vavg L-N. Documentation addresses are one-based.
constexpr uint16_t VOLTAGE_DOC_ADDRESS = 3036;
constexpr uint16_t CURRENT_DOC_ADDRESS = 3010;
constexpr uint16_t POWER_DOC_ADDRESS = 3060;
constexpr uint16_t POWER_FACTOR_DOC_ADDRESS = 3084;
constexpr uint16_t FREQUENCY_DOC_ADDRESS = 3110;
constexpr uint16_t ENERGY_DOC_ADDRESS = 2700;

constexpr EnergyRegisterMode ENERGY_MODE = EnergyRegisterMode::Float32;

}  // namespace PowerMeterProfile

#endif
