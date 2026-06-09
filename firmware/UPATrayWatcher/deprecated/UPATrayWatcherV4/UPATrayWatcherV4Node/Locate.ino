static bool locateActive = false;
static unsigned long locateStartedAt = 0;
static unsigned long locateUntil = 0;

void stopLocateSignal() {
  locateActive = false;
  locateStartedAt = 0;
  locateUntil = 0;
  setBuzzerForced(false);
  setIndicatorRelayForced(false);
  setRelayLamp1Forced(false);
  setRelayLamp2Forced(false);
}

void startLocateSignal() {
  locateActive = true;
  locateStartedAt = millis();
  locateUntil = locateStartedAt + LOCATE_SIGNAL_DURATION_MS;
}

void updateLocate(unsigned long now) {
  if (!locateActive) {
    return;
  }

  if (now >= locateUntil) {
    stopLocateSignal();
    return;
  }

  bool signalOn = ((now - locateStartedAt) % LOCATE_SIGNAL_CYCLE_MS) < LOCATE_SIGNAL_ON_MS;
  setBuzzerForced(signalOn);
  setIndicatorRelayForced(signalOn);
  setRelayLamp1Forced(signalOn);
  setRelayLamp2Forced(signalOn);
}
