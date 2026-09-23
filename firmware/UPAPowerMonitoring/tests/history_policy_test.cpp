#include <cassert>
#include <cstring>

#include "../UPAPowerMonitorV1/HistoryPolicy.h"

static void testFactoryDateFormatting() {
  char output[16] = {};
  assert(formatFactoryDate(2026, 9, 23, output, sizeof(output)));
  assert(std::strcmp(output, "2026-09-23") == 0);
}

static void testDailyGate() {
  assert(!isDailyHistoryDue(5, 59));
  assert(isDailyHistoryDue(6, 0));
  assert(isDailyHistoryDue(14, 37));
  assert(!isDailyHistoryDue(24, 0));
  assert(!isDailyHistoryDue(6, 60));
}

static void testLateStartIsEligible() {
  // A device that starts after the daily gate can still send today's snapshot.
  assert(isDailyHistoryDue(8, 15));
}

static void testDailyDocumentIdFormatting() {
  char output[9] = {};
  assert(formatDailyDocumentId(2026, 9, 23, output, sizeof(output)));
  assert(std::strcmp(output, "20260923") == 0);
}

static void testRawDailyPayloadPreservesFields() {
  const RawPowerHistoryPayload payload = makeRawPowerHistoryPayload(
      128453.7f, 78.4f, 229.77f, 122.67f, 0.96f, 50.02f);
  assert(payload.energyKwhDelivered == 128453.7f);
  assert(payload.activePowerKw == 78.4f);
  assert(payload.voltageAvg == 229.77f);
  assert(payload.currentAvg == 122.67f);
  assert(payload.powerFactor == 0.96f);
  assert(payload.frequencyHz == 50.02f);
}

static void testLateStartPendingRetryAndConflictCompletion() {
  assert(isDailyHistoryDue(8, 15));

  DailyHistoryUploadState state;
  assert(dailyHistoryCanCaptureNewDate(state));

  state.pending = true;
  assert(!dailyHistoryCanCaptureNewDate(state));
  assert(dailyHistoryCanEnqueue(state, false));

  dailyHistoryMarkEnqueued(state);
  assert(state.inFlight);
  assert(!dailyHistoryCanEnqueue(state, false));

  dailyHistoryMarkRetry(state);
  assert(state.pending);
  assert(!state.inFlight);
  assert(!dailyHistoryCanEnqueue(state, true));
  assert(dailyHistoryCanEnqueue(state, false));

  dailyHistoryMarkEnqueued(state);
  assert(dailyHistoryResultCompletes(409));
  dailyHistoryMarkCompleted(state);
  assert(dailyHistoryCanCaptureNewDate(state));
}

int main() {
  testFactoryDateFormatting();
  testDailyGate();
  testLateStartIsEligible();
  testDailyDocumentIdFormatting();
  testRawDailyPayloadPreservesFields();
  testLateStartPendingRetryAndConflictCompletion();
}
