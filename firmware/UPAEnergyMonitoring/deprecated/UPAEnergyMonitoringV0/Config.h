#ifndef CONFIG_H
#define CONFIG_H

#define API_KEY "AIzaSyA-zsipOueOfIc1coU6gW380EN_hgetYxg"
#define USER_EMAIL "admin@gmail.com"
#define USER_PASSWORD "admin123"
#define FIREBASE_PROJECT_ID "ot-energymonitoring"
#define DATABASE_URL "https://ot-energymonitoring-default-rtdb.firebaseio.com/"

#define DEVICE_ID "device-2"
#define DEVICE_NAME "ESP32 PZEM004-T Monitor"
#define DEVICE_LOCATION "Living Room Main Panel"

#define ELECTRICITY_RATE_PEAK 1607.0f
#define ELECTRICITY_RATE_OFFPEAK 1038.0f

#define PZEM_RX_PIN 16
#define PZEM_TX_PIN 17

#define VOLTAGE_MIN 80.0
#define VOLTAGE_MAX 260.0
#define CURRENT_MIN 0.0
#define CURRENT_MAX 100.0
#define POWER_MIN 0.0
#define POWER_MAX 23000.0
#define ENERGY_MIN 0.0
#define ENERGY_MAX 9999.99
#define FREQUENCY_MIN 45.0
#define FREQUENCY_MAX 65.0
#define POWER_FACTOR_MIN 0.0
#define POWER_FACTOR_MAX 1.0

#define REALTIME_INTERVAL 5000UL
#define FIRESTORE_INTERVAL 600000UL
#define COMMAND_CHECK_INTERVAL 5000UL

#endif