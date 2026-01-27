#ifndef CONFIG_H
#define CONFIG_H

#define BUTTON_PIN 16
#define FEEDBACK_PIN 13
#define RELAY_PIN 27

#define RELAY_ON_LEVEL LOW
#define RELAY_OFF_LEVEL HIGH

#define FEEDBACK_ACTIVE_LEVEL HIGH

#define BUTTON_DEBOUNCE_MS 50
#define RELAY_PULSE_MS 200
#define FEEDBACK_DEBOUNCE_MS 80
#define FEEDBACK_STABLE_MS 3000
#define FEEDBACK_BLINK_WINDOW_MS 3000
#define FEEDBACK_BLINK_TOGGLES 4
#define SERIAL_BAUD 115200
#define STATUS_LOG_INTERVAL_MS 500

#define DEVICE_ID "device-1"
#define DEVICE_NAME "Cooler Monitor A1"
#define DEVICE_LOCATION "Cooler Room"
#define DEVICE_FIRMWARE "1.0.0"

#define API_KEY "AIzaSyBGAUAiNODhjm1AG9uH6Motf8nhS3Ohha0"
#define USER_EMAIL "admin@gmail.com"
#define USER_PASSWORD "admin123"
#define DATABASE_URL "https://ot-upa-insight-default-rtdb.firebaseio.com"
#define FIREBASE_PROJECT_ID "ot-upa-insight"

#define FIREBASE_STATUS_INTERVAL_MS 2000
#define FIREBASE_CONTROL_POLL_MS 1000

#endif
