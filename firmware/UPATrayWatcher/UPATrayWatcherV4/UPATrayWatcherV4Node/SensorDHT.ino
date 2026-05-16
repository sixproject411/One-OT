void initDHT22() {
  dht.begin();
}

bool readDHT22(float &temperature, float &humidity) {
  temperature = dht.readTemperature();
  humidity = dht.readHumidity();

  if (!isnan(temperature) && !isnan(humidity)) {
    return true;
  }

  dht.begin();
  delay(100);

  temperature = dht.readTemperature();
  humidity = dht.readHumidity();

  return !isnan(temperature) && !isnan(humidity);
}
