#include <cassert>

#include "../UPAPowerMonitorV1/DiagnosticsLabels.h"

int main() {
  assert(strcmp(upaResetReasonName(8), "TG1WDT_SYS_RESET") == 0);
  assert(strcmp(upaResetReasonName(1), "POWERON_RESET") == 0);
  assert(strcmp(upaResetReasonName(255), "UNKNOWN") == 0);
}
