#include "esp_heap_caps.h"

extern volatile bool shouldReportMem;
extern volatile bool memReportLoopPrinted;
extern String serialInputBuffer;

void handleSerialInput() {
  while (Serial.available() > 0) {
    char ch = (char)Serial.read();
    if (ch == '\n') {
      String command = serialInputBuffer;
      command.trim();
      serialInputBuffer = "";
      if (command.length() == 0) {
        continue;
      }
      if (command == "MEMSIZE") {
        shouldReportMem = true;
        memReportLoopPrinted = false;
      }
    } else if (ch != '\r') {
      serialInputBuffer += ch;
    }
  }
}

void printMemStatus(const char *tag) {
  UBaseType_t watermark = uxTaskGetStackHighWaterMark(NULL);
  uint32_t freeHeap = esp_get_free_heap_size();
  uint32_t largestBlock = heap_caps_get_largest_free_block(MALLOC_CAP_8BIT);

  Serial.print(tag);
  Serial.print(F(" core "));
  Serial.print(xPortGetCoreID());
  Serial.print(F(" | stack words "));
  Serial.print(watermark);
  Serial.print(F(" | heap "));
  Serial.print(freeHeap);
  Serial.print(F(" | largest "));
  Serial.println(largestBlock);
}
