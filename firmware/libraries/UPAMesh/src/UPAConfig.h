#pragma once

#include <Arduino.h>

#ifdef ESP32
static constexpr uint16_t UPA_MAX_PENDING = 32;
static constexpr uint16_t UPA_MAX_QUEUE = 50;
static constexpr uint16_t UPA_MAX_NODES = 20;
static constexpr uint16_t UPA_MAX_PROCESSED_IDS = 100;
static constexpr uint8_t UPA_MAX_PATH_LENGTH = 10;
static constexpr uint16_t UPA_MAX_REPEATERS = 15;
static constexpr uint16_t UPA_MAX_ACK_TRACES = 20;
static constexpr uint16_t UPA_MAX_BROADCASTS = 10;
#else
static constexpr uint16_t UPA_MAX_PENDING = 16;
static constexpr uint16_t UPA_MAX_QUEUE = 25;
static constexpr uint16_t UPA_MAX_NODES = 10;
static constexpr uint16_t UPA_MAX_PROCESSED_IDS = 50;
static constexpr uint8_t UPA_MAX_PATH_LENGTH = 6;
static constexpr uint16_t UPA_MAX_REPEATERS = 8;
static constexpr uint16_t UPA_MAX_ACK_TRACES = 10;
static constexpr uint16_t UPA_MAX_BROADCASTS = 5;
#endif

static constexpr uint32_t UPA_TIME_SYNC_THRESHOLD_US = 5000000;
