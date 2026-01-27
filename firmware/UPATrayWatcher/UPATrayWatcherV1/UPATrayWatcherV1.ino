#include <EasyButton.h>
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>
#include "esp_heap_caps.h"
#include "Config.h"

const unsigned long MILESTONES[NUM_LEVELS] = {
  LEVEL_1_MS, LEVEL_2_MS, LEVEL_3_MS, LEVEL_4_MS, LEVEL_5_MS,
  LEVEL_6_MS, LEVEL_7_MS, LEVEL_8_MS, LEVEL_9_MS, LEVEL_10_MS,
  LEVEL_11_MS, LEVEL_12_MS, LEVEL_13_MS, LEVEL_14_MS, LEVEL_15_MS
};

EasyButton sensor(SENSOR_PIN, SENSOR_DEBOUNCE_MS, true, true);

volatile bool sensorPressedState = false;

volatile uint8_t currentLevel = 0;
bool continuousMode = false;
bool isBeeping = false;
uint8_t beepsRemaining = 0;
bool buzzerState = false;
unsigned long lastBeepTime = 0;

volatile bool shouldReportMem = false;
volatile bool memReportLoopPrinted = false;
String serialInputBuffer = "";

void setup() {
  Serial.begin(SERIAL_BAUD);
  sensor.begin();
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);

  esp_task_wdt_deinit();

  Serial.print(F("TrayWatcher V2.0 | "));
  Serial.println(F(MODE_NAME));

  Serial.println(F("Ready!"));
}

void loop() {
  handleSerialInput();
  if (shouldReportMem && !memReportLoopPrinted) {
    printMemStatus("Loop");
    memReportLoopPrinted = true;
    shouldReportMem = false;
  }

  sensor.read();

  if (sensor.isReleased()) {
    resetAlarmSystem();
    sensorPressedState = false;
    return;
  }

  sensorPressedState = sensor.isPressed();

  if (!continuousMode) {
    checkAlarmMilestones();
  }

  updateBeepPattern();
}
