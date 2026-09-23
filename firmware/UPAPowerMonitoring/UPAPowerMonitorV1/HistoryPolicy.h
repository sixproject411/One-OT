#ifndef UPA_POWER_MONITOR_HISTORY_POLICY_H
#define UPA_POWER_MONITOR_HISTORY_POLICY_H

#include <cstddef>
#include <cstdio>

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
