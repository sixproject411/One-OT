#include <cassert>
#include <cstdint>

enum class EnergyRegisterMode : uint8_t {
  Disabled,
  Float32,
};

#define SERIAL_8E1 0x0006
#include "../UPAPowerMonitorV1/PM5500Config.h"

static_assert(PM5500Profile::VOLTAGE_DOC_ADDRESS == 3036);
static_assert(PM5500Profile::CURRENT_DOC_ADDRESS == 3010);
static_assert(PM5500Profile::POWER_DOC_ADDRESS == 3060);
static_assert(PM5500Profile::POWER_FACTOR_DOC_ADDRESS == 3084);
static_assert(PM5500Profile::FREQUENCY_DOC_ADDRESS == 3110);
static_assert(PM5500Profile::ENERGY_DOC_ADDRESS == 2700);
static_assert(PM5500Profile::ENERGY_MODE == EnergyRegisterMode::Float32);

int main() {
  assert(PM5500Profile::SLAVE_ID == 1);
  assert(PM5500Profile::BAUD == 19200);
}
