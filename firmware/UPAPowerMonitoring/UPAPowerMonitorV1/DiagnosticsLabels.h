#ifndef UPA_POWER_MONITOR_DIAGNOSTICS_LABELS_H
#define UPA_POWER_MONITOR_DIAGNOSTICS_LABELS_H

#include <cstring>

inline const char *upaResetReasonName(unsigned long reason) {
  switch (reason) {
    case 0: return "POWERON_RESET";
    case 1: return "SW_RESET";
    case 2: return "OWDT_RESET";
    case 3: return "DEEPSLEEP_RESET";
    case 4: return "SDIO_RESET";
    case 5: return "TG0WDT_SYS_RESET";
    case 6: return "TG1WDT_SYS_RESET";
    case 7: return "RTCWDT_SYS_RESET";
    case 8: return "TG1WDT_SYS_RESET";
    case 9: return "RTCWDT_BROWN_OUT_RESET";
    case 10: return "RTCWDT_RTC_RESET";
    case 11: return "CPU_LOCKUP_RESET";
    default: return "UNKNOWN";
  }
}

#endif
