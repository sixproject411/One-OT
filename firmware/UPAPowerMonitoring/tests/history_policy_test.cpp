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

int main() {
  testFactoryDateFormatting();
  testDailyGate();
  testLateStartIsEligible();
  testDailyDocumentIdFormatting();
}
