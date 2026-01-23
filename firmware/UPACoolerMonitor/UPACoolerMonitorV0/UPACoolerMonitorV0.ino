
#include <EasyButton.h>
#include "Config.h"

EasyButton button(BUTTON_PIN, BUTTON_DEBOUNCE_MS, true, true);

bool isRelayOn = false;
bool feedbackOn = false;
unsigned long lastStatusLog = 0;
unsigned long relayOffAt = 0;

void setup() {
  Serial.begin(SERIAL_BAUD);
  initHardware();
  button.begin();
  button.onPressed(onButtonPressed);
  setRelayState(false);
}

void loop() {
  button.read();
  updateFeedback();
  handleRelayPulse();
  logStatusIfNeeded();
}
