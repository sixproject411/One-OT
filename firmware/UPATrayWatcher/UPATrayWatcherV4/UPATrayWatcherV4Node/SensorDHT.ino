uint8_t dhtConsecutiveFails = 0;

static bool dhtSanityCheck(float temp, float hum) {
  return temp >= -40.0f && temp <= 80.0f &&
         hum >= 0.0f && hum <= 100.0f;
}

void initDHT22() {
  dht.begin();
}

bool readDHT22(float &temperature, float &humidity) {
  for (uint8_t attempt = 0; attempt < 3; attempt++) {
    temperature = dht.readTemperature();
    humidity = dht.readHumidity();

    const bool ok = !isnan(temperature) && !isnan(humidity) && dhtSanityCheck(temperature, humidity);

    if (ok) {
      dhtConsecutiveFails = 0;
      return true;
    }

    if (attempt < 2) {
      delay(100);
    }
  }

  dhtConsecutiveFails++;
  dht.begin();
  return false;
}
