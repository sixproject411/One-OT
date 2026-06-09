#include <Preferences.h>
#include <time.h>

Preferences preferences;

#ifdef TEST_MODE
float generateRandomFloat(float min, float max) {
  return min + (max - min) * (random(1000) / 1000.0);
}
#endif

float getCurrentElectricityRate() {
  time_t now;
  time(&now);
  struct tm* timeInfo = localtime(&now);
  int hour = timeInfo->tm_hour;

  if (hour >= 18 && hour < 22) {
    return ELECTRICITY_RATE_PEAK;
  } else {
    return ELECTRICITY_RATE_OFFPEAK;
  }
}

void loadPersistentData() {
  preferences.begin("energy", true);
  sensorEnergy = preferences.getFloat("totalEnergy", 0.0f);
  sensorCost = preferences.getFloat("totalCost", 0.0f);
  preferences.end();

  Serial.printf("Loaded from Preferences - Energy: %.3f kWh, Cost: %.2f IDR\n",
                sensorEnergy, sensorCost);
}

void savePersistentData() {
  static float lastSavedEnergy = -1;
  static float lastSavedCost = -1;
  static unsigned long lastSaveTime = 0;

  unsigned long currentTime = millis();

  bool shouldSave = false;
  if (currentTime - lastSaveTime > 300000) {
    shouldSave = true;
  }
  if (fabs(sensorEnergy - lastSavedEnergy) > 0.001f) {
    shouldSave = true;
  }
  if (fabs(sensorCost - lastSavedCost) > 1.0f) {
    shouldSave = true;
  }

  if (shouldSave) {
    preferences.begin("energy", false);
    preferences.putFloat("totalEnergy", sensorEnergy);
    preferences.putFloat("totalCost", sensorCost);
    preferences.putULong("lastSaveTime", currentTime);
    preferences.end();

    lastSavedEnergy = sensorEnergy;
    lastSavedCost = sensorCost;
    lastSaveTime = currentTime;

    Serial.printf("💾 Saved to Preferences - Energy: %.3f kWh, Cost: %.2f IDR\n",
                  sensorEnergy, sensorCost);
  }
}
bool isValidReading(float voltage, float current, float power, float frequency, float powerFactor) {
  return (voltage >= VOLTAGE_MIN && voltage <= VOLTAGE_MAX && current >= CURRENT_MIN && current <= CURRENT_MAX && power >= POWER_MIN && power <= POWER_MAX && frequency >= FREQUENCY_MIN && frequency <= FREQUENCY_MAX && powerFactor >= POWER_FACTOR_MIN && powerFactor <= POWER_FACTOR_MAX);
}

void initSensor() {
#ifndef TEST_MODE
  Serial2.begin(9600, SERIAL_8N1, PZEM_RX_PIN, PZEM_TX_PIN);
#endif

  loadPersistentData();
}

void readSensorData() {
#ifdef TEST_MODE
  sensorVoltage = generateRandomFloat(VOLTAGE_MIN, VOLTAGE_MAX);
  sensorCurrent = generateRandomFloat(CURRENT_MIN, CURRENT_MAX);
  sensorPower = generateRandomFloat(POWER_MIN, POWER_MAX);
  sensorFrequency = generateRandomFloat(FREQUENCY_MIN, FREQUENCY_MAX);
  sensorPowerFactor = generateRandomFloat(POWER_FACTOR_MIN, POWER_FACTOR_MAX);

  float energyIncrement = sensorPower / 3600000.0;
  sensorEnergy += energyIncrement;

  float currentRate = getCurrentElectricityRate();
  float costIncrement = energyIncrement * currentRate;
  sensorCost += costIncrement;

  sensorEnergy = round(sensorEnergy * 1000) / 1000;
  sensorCost = round(sensorCost * 100) / 100;

#else
  float tempVoltage = pzem.voltage();
  float tempCurrent = pzem.current();
  float tempPower = pzem.power();
  float tempFrequency = pzem.frequency();
  float tempPowerFactor = pzem.pf();
  float tempEnergy = pzem.energy();

  if (isnan(tempVoltage) || isnan(tempCurrent) || isnan(tempPower) || isnan(tempFrequency) || isnan(tempPowerFactor) || isnan(tempEnergy)) {
    Serial.println("Sensor Task: NaN detected - keeping previous values");
    return;
  }

  if (!isValidReading(tempVoltage, tempCurrent, tempPower, tempFrequency, tempPowerFactor)) {
    Serial.println("Sensor Task: Out of range - keeping previous values");
    return;
  }

  if (tempPower < 0 || tempEnergy < 0) {
    Serial.println("Sensor Task: Negative values - keeping previous values");
    return;
  }

  sensorVoltage = tempVoltage;
  sensorCurrent = tempCurrent;
  sensorPower = tempPower;
  sensorFrequency = tempFrequency;
  sensorPowerFactor = tempPowerFactor;

  static float lastEnergy = -1.0f;
  if (lastEnergy < 0) {
    lastEnergy = tempEnergy;
    sensorEnergy = tempEnergy;
  } else {
    float energyUsed = tempEnergy - lastEnergy;
    if (energyUsed >= 0) {
      sensorEnergy = tempEnergy;
      float currentRate = getCurrentElectricityRate();
      sensorCost += energyUsed * currentRate;
      sensorCost = round(sensorCost * 100) / 100;
      lastEnergy = tempEnergy;
    }
  }
  savePersistentData();
#endif
}