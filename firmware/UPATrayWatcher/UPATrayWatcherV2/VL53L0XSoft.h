#ifndef VL53L0XSOFT_H
#define VL53L0XSOFT_H

#include "Config.h"

#if USE_SOFTWARE_I2C

#include <Wire.h>
#include <ESP32_SoftWire.h>

#define VL53L0X VL53L0XSoft
#define TwoWire SoftWire
#include <VL53L0X.h>
#undef TwoWire
#undef VL53L0X

#endif

#endif
