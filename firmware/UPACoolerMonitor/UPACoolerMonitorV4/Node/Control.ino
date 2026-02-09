bool getJsonString(FirebaseJson &json, const String &path, String &out) {
  FirebaseJsonData data;
  if (json.get(data, path) && data.success) {
    out = data.to<String>();
    return true;
  }
  return false;
}

bool getJsonInt(FirebaseJson &json, const String &path, int &out) {
  FirebaseJsonData data;
  if (json.get(data, path) && data.success) {
    out = data.to<int>();
    return true;
  }
  return false;
}

void handleControlMessage(FirebaseJson &json) {
  String target;
  if (getJsonString(json, "deviceId", target) && target != DEVICE_ID) {
    return;
  }

  String msgId;
  bool hasMsgId = getJsonString(json, "msgId", msgId);
  if (hasMsgId && msgId == lastControlMsgId) {
    sendControlAck(msgId, "duplicate");
    return;
  }

  int state = 0;
  if (getJsonInt(json, "payload/state", state)) {
    if (state == 1) {
      startRelayPulse();
    }
  }

  int pulseValue = 0;
  if (getJsonInt(json, "payload/pulseMs", pulseValue)) {
    if (pulseValue > 0) {
      uint16_t nextPulseMs = pulseValue > RELAY_PULSE_MAX_MS
                               ? RELAY_PULSE_MAX_MS
                               : static_cast<uint16_t>(pulseValue);
      if (nextPulseMs != relayPulseMs) {
        relayPulseMs = nextPulseMs;
        preferences.putUShort("pulseMs", relayPulseMs);
      }
    }
  }

  int modeValue = 0;
  if (getJsonInt(json, "payload/feedbackMode", modeValue)) {
    if (modeValue == FEEDBACK_MODE_DIGITAL || modeValue == FEEDBACK_MODE_ANALOG) {
      uint8_t nextMode = static_cast<uint8_t>(modeValue);
      if (nextMode != feedbackMode) {
        feedbackMode = nextMode;
        preferences.putUChar("fbMode", feedbackMode);
      }
    }
  }

  int thresholdValue = 0;
  if (getJsonInt(json, "payload/feedbackThreshold", thresholdValue)) {
    if (thresholdValue > 0) {
      uint16_t nextThreshold = thresholdValue > FEEDBACK_THRESHOLD_MAX
                                 ? FEEDBACK_THRESHOLD_MAX
                                 : static_cast<uint16_t>(thresholdValue);
      if (nextThreshold != feedbackThreshold) {
        feedbackThreshold = nextThreshold;
        preferences.putUShort("fbTh", feedbackThreshold);
      }
    }
  }

  int levelValue = 0;
  if (getJsonInt(json, "payload/feedbackActiveLevel", levelValue)) {
    if (levelValue == LOW || levelValue == HIGH) {
      uint8_t nextLevel = static_cast<uint8_t>(levelValue);
      if (nextLevel != feedbackActiveLevel) {
        feedbackActiveLevel = nextLevel;
        preferences.putUChar("fbLevel", feedbackActiveLevel);
      }
    }
  }

  if (hasMsgId) {
    lastControlMsgId = msgId;
    sendControlAck(msgId, "ok");
  }
}
