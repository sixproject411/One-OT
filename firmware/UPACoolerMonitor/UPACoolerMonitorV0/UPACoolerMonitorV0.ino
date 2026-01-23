
#include <EasyButton.h>
#include "Config.h"

EasyButton button(BUTTON_PIN, BUTTON_DEBOUNCE_MS, true, true);

enum FeedbackState {
  FEEDBACK_OFF,
  FEEDBACK_ON,
  FEEDBACK_ERROR
};

bool isRelayOn = false;
bool feedbackOn = false;
bool rawFeedbackState = false;
bool debouncedFeedbackState = false;
FeedbackState feedbackState = FEEDBACK_OFF;
unsigned long lastStatusLog = 0;
unsigned long relayOffAt = 0;
unsigned long lastFeedbackChangeMs = 0;
unsigned long lastRawChangeMs = 0;
unsigned long blinkWindowStartMs = 0;
uint8_t blinkToggleCount = 0;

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
