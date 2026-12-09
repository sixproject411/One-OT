#ifndef UPA_POWER_MONITOR_HISTORY_POLICY_H
#define UPA_POWER_MONITOR_HISTORY_POLICY_H

#include <cmath>
#include <cstddef>
#include <cstdio>

struct DailyHistoryUploadState {
  bool pending = false;
  bool inFlight = false;
};

inline bool dailyHistoryCanCaptureNewDate(const DailyHistoryUploadState &state) {
  return !state.pending;
}

inline bool dailyHistoryCanEnqueue(const DailyHistoryUploadState &state, bool retryBlocked) {
  return state.pending && !state.inFlight && !retryBlocked;
}

inline void dailyHistoryMarkEnqueued(DailyHistoryUploadState &state) {
  state.inFlight = true;
}

inline void dailyHistoryMarkRetry(DailyHistoryUploadState &state) {
  state.inFlight = false;
}

inline bool dailyHistoryResultCompletes(int errorCode) {
  return errorCode == 0 || errorCode == 409;
}

inline void dailyHistoryMarkCompleted(DailyHistoryUploadState &state) {
  state.pending = false;
  state.inFlight = false;
}

struct RawPowerHistoryPayload {
  float energyKwhDelivered;
  float activePowerKw;
  float voltageAvg;
  float currentAvg;
  float powerFactor;
  float frequencyHz;
  float energyLwbpKwh;
  float energyWbpKwh;
};

inline RawPowerHistoryPayload makeRawPowerHistoryPayload(
  float energyKwhDelivered, float activePowerKw, float voltageAvg,
  float currentAvg, float powerFactor, float frequencyHz,
  float energyLwbpKwh = NAN, float energyWbpKwh = NAN) {
  return {
    energyKwhDelivered,
    activePowerKw,
    voltageAvg,
    currentAvg,
    powerFactor,
    frequencyHz,
    energyLwbpKwh,
    energyWbpKwh,
  };
}

inline bool isDailyHistoryDue(int hour, int minute) {
  return hour >= 6 && hour < 24 && minute >= 0 && minute < 60;
}

inline bool formatFactoryDate(int year, int month, int day, char *output, size_t outputSize) {
  if (output == nullptr || outputSize == 0) return false;
  const int written = std::snprintf(output, outputSize, "%04d-%02d-%02d", year, month, day);
  return written >= 0 && static_cast<size_t>(written) < outputSize;
}

inline bool formatDailyDocumentId(int year, int month, int day, char *output, size_t outputSize) {
  if (output == nullptr || outputSize == 0) return false;
  const int written = std::snprintf(output, outputSize, "%04d%02d%02d", year, month, day);
  return written >= 0 && static_cast<size_t>(written) < outputSize;
}

#endif
