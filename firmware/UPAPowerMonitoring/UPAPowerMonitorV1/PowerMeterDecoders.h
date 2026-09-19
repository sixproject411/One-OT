#ifndef UPA_POWER_METER_DECODERS_H
#define UPA_POWER_METER_DECODERS_H

#include <cmath>
#include <cstdint>
#include <cstring>

static inline float decodeFloat32Registers(const uint16_t *registers) {
  const uint32_t bits = (static_cast<uint32_t>(registers[0]) << 16) | registers[1];
  float value;
  std::memcpy(&value, &bits, sizeof(value));
  return value;
}

static inline bool decodeFourQuadrantPowerFactor(const uint16_t *registers, float &value) {
  const float rawValue = decodeFloat32Registers(registers);
  if (!std::isfinite(rawValue) || rawValue < -2.0f || rawValue > 2.0f) {
    value = NAN;
    return false;
  }

  if (rawValue > 1.0f) {
    value = 2.0f - rawValue;
  } else if (rawValue < -1.0f) {
    value = -2.0f - rawValue;
  } else {
    value = rawValue;
  }

  return std::isfinite(value);
}

#endif
