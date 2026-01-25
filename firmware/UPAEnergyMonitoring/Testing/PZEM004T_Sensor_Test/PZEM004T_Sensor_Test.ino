#include <PZEM004Tv30.h>

#define PZEM_RX_PIN 16
#define PZEM_TX_PIN 17
PZEM004Tv30 pzem(Serial2, PZEM_RX_PIN, PZEM_TX_PIN);

unsigned long lastReadingTime = 0;
const unsigned long READING_INTERVAL = 2000;

void setup() {
  Serial.begin(115200);

  Serial2.begin(9600, SERIAL_8N1, PZEM_RX_PIN, PZEM_TX_PIN);

  Serial.println("=== PZEM004T Sensor Test ===");
  Serial.println("Pastikan sensor terhubung ke AC power 230V!");
  Serial.println("RX Pin: GPIO 16, TX Pin: GPIO 17");
  Serial.println("Reading interval: 2 seconds");
  Serial.println();
}

void loop() {
  if (millis() - lastReadingTime >= READING_INTERVAL) {
    lastReadingTime = millis();

    float voltage = pzem.voltage();
    float current = pzem.current();
    float power = pzem.power();
    float energy = pzem.energy();
    float frequency = pzem.frequency();
    float powerFactor = pzem.pf();

    Serial.println("=== Sensor Reading ===");
    Serial.printf("Time: %lu ms\n", millis());

    if (!isnan(voltage)) {
      Serial.printf("✓ Voltage: %.2f V\n", voltage);
    } else {
      Serial.println("✗ Voltage: ERROR (NaN)");
    }

    if (!isnan(current)) {
      Serial.printf("✓ Current: %.2f A\n", current);
    } else {
      Serial.println("✗ Current: ERROR (NaN)");
    }

    if (!isnan(power)) {
      Serial.printf("✓ Power: %.2f W\n", power);
    } else {
      Serial.println("✗ Power: ERROR (NaN)");
    }

    if (!isnan(energy)) {
      Serial.printf("✓ Energy: %.3f kWh\n", energy);
    } else {
      Serial.println("✗ Energy: ERROR (NaN)");
    }

    if (!isnan(frequency)) {
      Serial.printf("✓ Frequency: %.1f Hz\n", frequency);
    } else {
      Serial.println("✗ Frequency: ERROR (NaN)");
    }

    if (!isnan(powerFactor)) {
      Serial.printf("✓ Power Factor: %.2f\n", powerFactor);
    } else {
      Serial.println("✗ Power Factor: ERROR (NaN)");
    }

    bool allValid = !isnan(voltage) && !isnan(current) && !isnan(power) && !isnan(energy) && !isnan(frequency) && !isnan(powerFactor);

    if (allValid) {
      Serial.println("✓ Status: ALL READINGS VALID");
    } else {
      Serial.println("✗ Status: SOME READINGS INVALID");
      Serial.println("  Tips:");
      Serial.println("  - Pastikan sensor terhubung ke AC power 230V");
      Serial.println("  - Cek koneksi kabel RX/TX (coba swap jika perlu)");
      Serial.println("  - Pastikan pin 5V dan GND terhubung");
    }

    Serial.println("========================");
    Serial.println();
  }
}