#include <esp32-hal-adc.h>

unsigned long lastAnalogReadAt = 0;

uint16_t readAnalogAverage(uint8_t pin) {
  uint32_t total = 0;

  for (uint8_t sample = 0; sample < ANALOG_READ_SAMPLES; sample++) {
    total += static_cast<uint32_t>(analogRead(pin));
    delayMicroseconds(ANALOG_SAMPLE_DELAY_US);
  }

  return static_cast<uint16_t>(total / ANALOG_READ_SAMPLES);
}

bool isAnalogReadValid(uint16_t rawValue) {
  return rawValue <= 4095;
}

void initAnalogPin(uint8_t pin) {
  pinMode(pin, INPUT);
  analogSetPinAttenuation(pin, ANALOG_INPUT_ATTENUATION);
}

void initAnalogSensors() {
  analogReadResolution(12);
  initAnalogPin(PIN_SENSOR_ADC_1);
  initAnalogPin(PIN_SENSOR_ADC_2);

  currentSensor1Raw = readAnalogAverage(PIN_SENSOR_ADC_1);
  currentSensor2Raw = readAnalogAverage(PIN_SENSOR_ADC_2);
  sensor1ReadOk = isAnalogReadValid(currentSensor1Raw);
  sensor2ReadOk = isAnalogReadValid(currentSensor2Raw);
  sensor1Ok = sensor1ReadOk;
  sensor2Ok = sensor2ReadOk;
  sensor1FaultStartedAt = sensor1ReadOk ? 0 : millis();
  sensor2FaultStartedAt = sensor2ReadOk ? 0 : millis();

  performPOST();
}

bool updateAnalogSensorsIfDue(unsigned long now) {
  if (lastAnalogReadAt != 0 && now - lastAnalogReadAt < ANALOG_READ_INTERVAL_MS) {
    return false;
  }

  lastAnalogReadAt = now;

  const uint16_t raw1 = readAnalogAverage(PIN_SENSOR_ADC_1);
  const uint16_t raw2 = readAnalogAverage(PIN_SENSOR_ADC_2);

  sensor1ReadOk = isAnalogReadValid(raw1);
  sensor2ReadOk = isAnalogReadValid(raw2);
  sensor1Ok = sensor1ReadOk;
  sensor2Ok = sensor2ReadOk;

  if (sensor1ReadOk) {
    currentSensor1Raw = raw1;
    sensor1FaultStartedAt = 0;
  } else if (sensor1FaultStartedAt == 0) {
    sensor1FaultStartedAt = now;
  }

  if (sensor2ReadOk) {
    currentSensor2Raw = raw2;
    sensor2FaultStartedAt = 0;
  } else if (sensor2FaultStartedAt == 0) {
    sensor2FaultStartedAt = now;
  }

  return true;
}
