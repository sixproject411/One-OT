#include <cassert>
#include <cmath>
#include <cstdint>
#include <cstring>

#include "../UPAPowerMonitorV1/PowerMeterDecoders.h"

static uint16_t highWord(float value) {
  uint32_t bits = 0;
  std::memcpy(&bits, &value, sizeof(bits));
  return static_cast<uint16_t>(bits >> 16);
}

static uint16_t lowWord(float value) {
  uint32_t bits = 0;
  std::memcpy(&bits, &value, sizeof(bits));
  return static_cast<uint16_t>(bits);
}

static void testFourQuadrantPowerFactor() {
  uint16_t registers[2] = {highWord(0.98f), lowWord(0.98f)};
  float value = NAN;

  assert(decodeFourQuadrantPowerFactor(registers, value));
  assert(std::fabs(value - 0.98f) < 0.0001f);

  registers[0] = highWord(1.25f);
  registers[1] = lowWord(1.25f);
  assert(decodeFourQuadrantPowerFactor(registers, value));
  assert(std::fabs(value - 0.75f) < 0.0001f);

  registers[0] = highWord(-1.25f);
  registers[1] = lowWord(-1.25f);
  assert(decodeFourQuadrantPowerFactor(registers, value));
  assert(std::fabs(value + 0.75f) < 0.0001f);
}

static void testInvalidPowerFactor() {
  uint16_t registers[2] = {highWord(2.1f), lowWord(2.1f)};
  float value = 0.0f;

  assert(!decodeFourQuadrantPowerFactor(registers, value));
  assert(std::isnan(value));
}

int main() {
  testFourQuadrantPowerFactor();
  testInvalidPowerFactor();
}
