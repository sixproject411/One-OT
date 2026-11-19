#ifndef CONFIG_H
#define CONFIG_H

#define FEEDBACK_PIN 13
#define RELAY_PIN 27
#define FEEDBACK_ANALOG_PIN 32

#define RELAY_ON_LEVEL HIGH
#define RELAY_OFF_LEVEL LOW

#define FEEDBACK_ACTIVE_LEVEL HIGH

#define RELAY_PULSE_DEFAULT_MS 200
#define RELAY_PULSE_MAX_MS 5000
#define FEEDBACK_MODE_DIGITAL 0
#define FEEDBACK_MODE_ANALOG 1
#define FEEDBACK_THRESHOLD_DEFAULT 2000
#define FEEDBACK_THRESHOLD_MAX 4095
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

<<<<<<< HEAD
#define API_KEY "AIzaSyCVZ8CKL4BwupFpdoSVVGX_2Y8qocU2fKQ"
#define USER_EMAIL "admin@gmail.com"
#define USER_PASSWORD "admin123"
#define DATABASE_URL "https://six-project-ot-integrate-8b707-default-rtdb.asia-southeast1.firebasedatabase.app"
#define FIREBASE_PROJECT_ID "six-project-ot-integrate-8b707"
=======
#define API_KEY "AIzaSyBGAUAiNODhjm1AG9uH6Motf8nhS3Ohha0"
#define USER_EMAIL "admin@gmail.com"
#define USER_PASSWORD "admin123"
#define DATABASE_URL "https://ot-upa-insight-default-rtdb.firebaseio.com"
#define FIREBASE_PROJECT_ID "ot-upa-insight"
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)

#define FIREBASE_STATUS_INTERVAL_MS 2000
#define FIREBASE_CONTROL_POLL_MS 1000
#define FIREBASE_CONTROL_RESET_MS 10000

#define WIFI_LED_PIN 2
#define WIFI_LED_ON_LEVEL HIGH
#define WIFI_LED_OFF_LEVEL LOW

#define PORTAL_BUTTON_PIN 16
#define PORTAL_ISR_DEBOUNCE_MS 250

#define WIFI_AP_NAME "UPA-CoolerMonitor:device-1"
#define WIFI_AP_PASSWORD ""

#endif
