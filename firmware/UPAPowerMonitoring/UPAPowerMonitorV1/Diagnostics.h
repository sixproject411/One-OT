#ifndef UPA_POWER_MONITOR_DIAGNOSTICS_H
#define UPA_POWER_MONITOR_DIAGNOSTICS_H

#include <Arduino.h>
#include "DiagnosticsLabels.h"

#define UPA_DIAG_OFF 0
#define UPA_DIAG_ERROR 1
#define UPA_DIAG_NORMAL 2
#define UPA_DIAG_VERBOSE 3
#define UPA_DIAG_TRACE 4

#ifndef UPA_POWER_DIAGNOSTICS
#define UPA_POWER_DIAGNOSTICS UPA_DIAG_VERBOSE
#endif

void diagnosticsBegin();
void diagnosticsLoop();
void diagnosticsCheckpoint(const char *name);
void diagnosticsPrint();
void diagnosticsPrintHeap();
void diagnosticsNoteRestart(const char *reason);
void serviceDiagnosticsHistory();
void diagnosticsOnFirebaseSessionShutdown();

#endif
