void initDHT22() {
  dht.begin();
}

bool readDHT22(float &temperature, float &humidity) {
  temperature = dht.readTemperature();
  humidity = dht.readHumidity();

  const bool ok = !isnan(temperature) && !isnan(humidity);

  if (!ok) {
    dht.begin();
  }

  return ok;
}
