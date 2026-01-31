void printStatus() {
  Serial.print("Device: ");
  Serial.print(DEVICE_ID);
  Serial.print(" | Name: ");
  Serial.print(DEVICE_NAME);
  Serial.print(" | Location: ");
  Serial.println(DEVICE_LOCATION);
  Serial.print("Firmware: ");
  Serial.println(DEVICE_FIRMWARE);
  Serial.print("Relay: ");
  Serial.print(isRelayOn ? "ON" : "OFF");
  Serial.print(" | Pulse: ");
  Serial.print(relayPulseMs);
  Serial.println("ms");
  Serial.print("Feedback: ");
  if (feedbackState == FEEDBACK_ON) {
    Serial.print("ON");
  } else if (feedbackState == FEEDBACK_OFF) {
    Serial.print("OFF");
  } else {
    Serial.print("ERROR");
  }
  Serial.print(" | Raw: ");
  Serial.print(rawFeedbackState ? 1 : 0);
  Serial.print(" | Debounced: ");
  Serial.print(debouncedFeedbackState ? 1 : 0);
  Serial.print(" | Toggles: ");
  Serial.println(blinkToggleCount);
  Serial.print("Mode: ");
  Serial.print(feedbackMode == FEEDBACK_MODE_ANALOG ? "analog" : "digital");
  Serial.print(" | Threshold: ");
  Serial.print(feedbackThreshold);
  Serial.print(" | ADC: ");
  Serial.println(lastFeedbackAdc);
  Serial.print("Uptime: ");
  Serial.print(millis() / 1000);
  Serial.println("s");
}

void handleUsbSerialCommand(const String &line) {
  if (line.length() == 0) {
    return;
  }

  if (line.equalsIgnoreCase("STATUS")) {
    printStatus();
    return;
  }

  if (line.equalsIgnoreCase("DEBUG_ON")) {
    debugEnabled = true;
    Serial.println("Debug on");
    return;
  }

  if (line.equalsIgnoreCase("DEBUG_OFF")) {
    debugEnabled = false;
    Serial.println("Debug off");
    return;
  }

  if (line.equalsIgnoreCase("MEMSIZE")) {
#if defined(ESP32)
    Serial.print("Free heap: ");
    Serial.println(ESP.getFreeHeap());
#elif defined(ESP8266)
    Serial.print("Free heap: ");
    Serial.println(ESP.getFreeHeap());
#else
    Serial.println("Free heap: N/A");
#endif
    return;
  }

  if (line.equalsIgnoreCase("PULSE")) {
    startRelayPulse();
    Serial.println("Pulse triggered");
    return;
  }

  if (line.startsWith("PULSE ")) {
    int spaceIndex = line.indexOf(' ');
    int pulseMs = line.substring(spaceIndex + 1).toInt();
    if (pulseMs > 0 && pulseMs <= RELAY_PULSE_MAX_MS) {
      relayPulseMs = static_cast<uint16_t>(pulseMs);
      startRelayPulse();
      Serial.println("Pulse triggered");
    } else {
      Serial.println("PULSE <ms>");
    }
    return;
  }

  if (line.equalsIgnoreCase("HELP")) {
    Serial.println("Commands: STATUS | PULSE [ms] | DEBUG_ON | DEBUG_OFF | MEMSIZE | HELP");
    return;
  }

  Serial.println("Commands: STATUS | PULSE [ms] | DEBUG_ON | DEBUG_OFF | MEMSIZE | HELP");
}

void handleUsbSerial() {
  if (!Serial.available()) {
    return;
  }

  String line = Serial.readStringUntil('\n');
  line.trim();
  handleUsbSerialCommand(line);
}
