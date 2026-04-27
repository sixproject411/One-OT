void initDHT22() {
  dht.begin();
}

bool readDHT22(float &temperature, float &humidity) {
  temperature = dht.readTemperature();
  humidity = dht.readHumidity();

  return !isnan(temperature) && !isnan(humidity);
}
