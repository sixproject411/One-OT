# Task 1 Implementation Report — Firmware Daily Raw History

## Outcome

Implemented daily raw Power Monitor snapshots while preserving existing 15-minute history, diagnostics, OTA, remote control, latest writes, and PM polling flow.

## Files changed

- `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/FirestoreHistory.ino`
  - Added independent daily pending/in-flight/retry/backoff state.
  - Added local-time 06:00 eligibility gate and late-start handling.
  - Added deterministic `dailyHistory/YYYYMMDD` create-document writes.
  - Added 409-as-success handling and Firebase-session retry cleanup.
  - Added `factoryDate` to 15-minute and daily documents.
  - Daily payload uses current raw reading fields without aggregation.
- `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/NetworkFirebase.ino`
  - Configured WIB (`TZ=WIB-7`) after NTP setup while retaining UTC `gmtime_r` timestamp formatting.
  - Called `servicePowerDailyHistory()` independently after existing 15-minute history servicing.
  - Reset daily callback state during Firebase session shutdown.
- `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/UPAPowerMonitorV1.ino`
  - Included `HistoryPolicy.h` and declared daily-history interfaces.
- `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/HistoryPolicy.h`
  - Added pure host-testable helpers: `isDailyHistoryDue`, `formatFactoryDate`, and `formatDailyDocumentId`.
- `firmware/UPAPowerMonitoring/tests/history_policy_test.cpp`
  - Added tests for factory-date formatting, 06:00 gate, late-start eligibility, and deterministic daily IDs.

## Tests

### TDD failing test

Command:

```bash
g++ -std=c++17 -I firmware/UPAPowerMonitoring/UPAPowerMonitorV1 firmware/UPAPowerMonitoring/tests/history_policy_test.cpp -o /tmp/upa-history-policy-test
```

Output:

```text
firmware/UPAPowerMonitoring/tests/history_policy_test.cpp:4:10: fatal error: ../UPAPowerMonitorV1/HistoryPolicy.h: No such file or directory
    4 | #include "../UPAPowerMonitorV1/HistoryPolicy.h"
      |          ^~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
compilation terminated.
```

### Passing focused tests

Command:

```bash
g++ -std=c++17 -I firmware/UPAPowerMonitoring/UPAPowerMonitorV1 firmware/UPAPowerMonitoring/tests/history_policy_test.cpp -o /tmp/upa-history-policy-test
```

Output: no output; exit code `0`.

Command:

```bash
/tmp/upa-history-policy-test
```

Output: no output; exit code `0`.

Command:

```bash
g++ -std=c++17 firmware/UPAPowerMonitoring/tests/DiagnosticsLabelsTest.cpp -o /tmp/upa-diagnostics-labels-test
```

Output: no output; exit code `0`.

Command:

```bash
/tmp/upa-diagnostics-labels-test
```

Output: no output; exit code `0`.

Command:

```bash
g++ -std=c++17 -I firmware/UPAPowerMonitoring/UPAPowerMonitorV1 firmware/UPAPowerMonitoring/tests/PowerMeterDecodersTest.cpp -o /tmp/upa-power-meter-decoders-test
```

Output: no output; exit code `0`.

Command:

```bash
/tmp/upa-power-meter-decoders-test
```

Output: no output; exit code `0`.

Command:

```bash
g++ -std=c++17 firmware/UPAPowerMonitoring/tests/PM5330ProfileTest.cpp -o /tmp/upa-pm5330-profile-test && g++ -std=c++17 firmware/UPAPowerMonitoring/tests/PM5500ProfileTest.cpp -o /tmp/upa-pm5500-profile-test
```

Output: no output; exit code `0`.

Command:

```bash
/tmp/upa-pm5330-profile-test && /tmp/upa-pm5500-profile-test
```

Output: no output; exit code `0`.

Command:

```bash
git diff HEAD^ HEAD --check
```

Output: no output; exit code `0`.

## Commit

```text
fead00e90a984b7df24814891cfeea6ab9fe1054
feat: add daily power history snapshots
```

## Concerns

- `arduino-cli` is unavailable in this environment, so ESP32 board compilation and hardware Firebase/NTP behavior remain unverified. Host tests and diff checks pass.
- No Firebase deployment or firmware upload was performed.
