#ifndef UPA_POWER_METER_DECODERS_H
#define UPA_POWER_METER_DECODERS_H

#include <cmath>
#include <cstdint>
#include <cstring>

static inline bool isSchneiderInvalidFloat32(const uint16_t *registers) {
  return registers[0] == 0x8000 && registers[1] == 0x8000;
}

static inline float decodeFloat32Registers(const uint16_t *registers) {
  if (isSchneiderInvalidFloat32(registers)) {
    return NAN;
  }
  const uint32_t bits = (static_cast<uint32_t>(registers[0]) << 16) | registers[1];
  float value;
  std::memcpy(&value, &bits, sizeof(value));
  return value;
}

static inline bool decodeInt64WhToKwh(const uint16_t *registers, float &kwhOut) {
  if ((registers[0] == 0x8000 && registers[1] == 0x0000 && registers[2] == 0x0000 && registers[3] == 0x0000)
      || (registers[0] == 0x8000 && registers[1] == 0x8000 && registers[2] == 0x8000 && registers[3] == 0x8000)) {
    kwhOut = NAN;
    return false;
  }
  const uint64_t raw = (static_cast<uint64_t>(registers[0]) << 48)
                     | (static_cast<uint64_t>(registers[1]) << 32)
                     | (static_cast<uint64_t>(registers[2]) << 16)
                     | static_cast<uint64_t>(registers[3]);
  const int64_t wh = static_cast<int64_t>(raw);
  if (wh < 0) {
    kwhOut = NAN;
    return false;
  }
  kwhOut = static_cast<float>(static_cast<double>(wh) / 1000.0);
  return std::isfinite(kwhOut);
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
