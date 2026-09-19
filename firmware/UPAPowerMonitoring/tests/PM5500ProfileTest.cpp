#include <cassert>
#include <cstdint>

enum class EnergyRegisterMode : uint8_t {
  Disabled,
  Float32,
};

#define SERIAL_8E1 0x0006
#include "../UPAPowerMonitorV1/PM5500Config.h"

static_assert(PowerMeterProfile::VOLTAGE_DOC_ADDRESS == 3036);
static_assert(PowerMeterProfile::CURRENT_DOC_ADDRESS == 3010);
static_assert(PowerMeterProfile::POWER_DOC_ADDRESS == 3060);
static_assert(PowerMeterProfile::POWER_FACTOR_DOC_ADDRESS == 3084);
static_assert(PowerMeterProfile::FREQUENCY_DOC_ADDRESS == 3110);
static_assert(PowerMeterProfile::ENERGY_DOC_ADDRESS == 2700);
static_assert(PowerMeterProfile::ENERGY_MODE == EnergyRegisterMode::Disabled);

int main() {
  assert(PowerMeterProfile::SLAVE_ID == 1);
  assert(PowerMeterProfile::BAUD == 19200);
}
