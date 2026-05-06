void initDHT22() {
#if USE_DUMMY_DHT
  return;
#else
  dht.begin();
#endif
}

bool readDHT22(float &temperature, float &humidity) {
#if USE_DUMMY_DHT
  static float dummyTemperature = DUMMY_DHT_TEMP_BASE_C;
  static float dummyHumidity = DUMMY_DHT_HUM_BASE_PCT;

  dummyTemperature += random(-100, 101) * (DUMMY_DHT_TEMP_STEP_C / 100.0f);
  dummyHumidity += random(-100, 101) * (DUMMY_DHT_HUM_STEP_PCT / 100.0f);

  const float tempMin = DUMMY_DHT_TEMP_BASE_C - DUMMY_DHT_TEMP_SWING_C;
  const float tempMax = DUMMY_DHT_TEMP_BASE_C + DUMMY_DHT_TEMP_SWING_C;
  const float humMin = DUMMY_DHT_HUM_BASE_PCT - DUMMY_DHT_HUM_SWING_PCT;
  const float humMax = DUMMY_DHT_HUM_BASE_PCT + DUMMY_DHT_HUM_SWING_PCT;

  if (dummyTemperature < tempMin) {
    dummyTemperature = tempMin;
  } else if (dummyTemperature > tempMax) {
    dummyTemperature = tempMax;
  }

  if (dummyHumidity < humMin) {
    dummyHumidity = humMin;
  } else if (dummyHumidity > humMax) {
    dummyHumidity = humMax;
  }

  temperature = dummyTemperature;
  humidity = dummyHumidity;
  return true;
#else
  temperature = dht.readTemperature();
  humidity = dht.readHumidity();

  const bool ok = !isnan(temperature) && !isnan(humidity);

  if (!ok) {
    dht.begin();
  }

  return ok;
#endif
}
