#include "Config.h"

#if USE_SOFTWARE_I2C

#include <Wire.h>
#include <ESP32_SoftWire.h>
#include "VL53L0XSoft.h"

extern SoftWire I2C_A;

#define VL53L0X VL53L0XSoft
#define TwoWire SoftWire
#define Wire I2C_A
#include "../libraries/VL53L0X/VL53L0X.cpp"
#undef Wire
#undef TwoWire
#undef VL53L0X

#endif
