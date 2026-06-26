String getSensorErr(bool sensorOk, bool readOk) {
  if (!sensorOk) return "SENSOR";
  if (!readOk) return "ERROR";
  return "";
}

String formatJsonFloat(float value, unsigned int decimals) {
  if (isnan(value) || isinf(value)) {
    return "null";
  }
  return String(value, decimals);
}

static bool configSent = false;

void resetNodeStatusFlags() {
  configSent = false;
  resetReasonSent = false;
}

void sendNodeStatus() {
  const unsigned long now = millis();
  const unsigned long muteRemainingSeconds = mutedUntil == UINT32_MAX
                                               ? 999999UL
                                               : (mutedUntil > now ? ((mutedUntil - now) + 999UL) / 1000UL : 0UL);
  String json;
  json.reserve(720);
  json += "{\"id\":";
  json += mesh.getNodeId();
  json += ",\"did\":\"";
  json += currentDeviceId;
  json += "\"";
  json += ",\"hw\":\"v5\"";
  json += ",\"b\":";
  json += bootCount;
  if (!resetReasonSent) {
    json += ",\"rr\":";
    json += lastResetReason;
    resetReasonSent = true;
  }
  if (!configSent) {
    json += ",\"holdMs\":";
    json += trayHoldMs;
    json += ",\"w1\":";
    json += warningThresholds[0];
    json += ",\"w2\":";
    json += warningThresholds[1];
    json += ",\"w3\":";
    json += warningThresholds[2];
    json += ",\"w4\":";
    json += warningThresholds[3];
    json += ",\"w5\":";
    json += warningThresholds[4];
    json += ",\"sendIvl\":";
    json += nodeSendIntervalMs;
    json += ",\"dhtIvl\":";
    json += dhtReadIntervalMs;
    json += ",\"detThr\":";
    json += trayDetectThresholdRaw;
    json += ",\"debMs\":";
    json += sensorDebounceMs;
    json += ",\"inv1\":";
    json += sensorInvert1 ? "true" : "false";
    json += ",\"inv2\":";
    json += sensorInvert2 ? "true" : "false";
    configSent = true;
  }
  json += ",\"t\":";
  json += formatJsonFloat(currentTemperature, 1);
  json += ",\"h\":";
  json += formatJsonFloat(currentHumidity, 1);
  json += ",\"d1\":";
  json += currentSensor1Raw;
  json += ",\"d1Ok\":";
  json += sensor1Ok && sensor1ReadOk ? "true" : "false";
  {
    String err = getSensorErr(sensor1Ok, sensor1ReadOk);
    if (err.length() > 0) {
      json += ",\"d1Err\":\"";
      json += err;
      json += "\"";
    }
  }
  json += ",\"d2\":";
  json += currentSensor2Raw;
  json += ",\"d2Ok\":";
  json += sensor2Ok && sensor2ReadOk ? "true" : "false";
  {
    String err = getSensorErr(sensor2Ok, sensor2ReadOk);
    if (err.length() > 0) {
      json += ",\"d2Err\":\"";
      json += err;
      json += "\"";
    }
  }
  json += ",\"s1\":";
  json += slotS1Occupied ? "true" : "false";
  json += ",\"s2\":";
  json += slotS2Occupied ? "true" : "false";
  json += ",\"s1t\":";
  json += slotS1Occupied ? (now - slotS1StartedAt) / 1000UL : 0UL;
  json += ",\"s2t\":";
  json += slotS2Occupied ? (now - slotS2StartedAt) / 1000UL : 0UL;
  json += ",\"al\":";
  json += activeAlarmPattern;
  json += ",\"i2c\":";
  json += sensorSubsystemFault ? "true" : "false";
  json += ",\"mu\":";
  json += muteRemainingSeconds;
  json += ",\"fh\":";
  json += getCurrentFreeHeap();
  json += ",\"mfh\":";
  json += getObservedMinFreeHeap();
  json += ",\"up\":";
  json += now / 1000UL;
  json += "}";
  mesh.sendToBridge(json);
}
