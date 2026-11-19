#ifndef CONFIG_H
#define CONFIG_H

#define BUTTON_PIN 16
#define FEEDBACK_PIN 17
#define RELAY_PIN 2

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

#define WIFI_AP_NAME "Device-Setup"
#define WIFI_AP_PASSWORD ""
#define WIFI_CONFIG_PORTAL_TIMEOUT 120
#define WIFI_MAX_OFFLINE_MS 900000
#define WIFI_MAX_DISCONNECT_MS 180000

#define WIFI_INTERNET_CHECK_URL "http://connectivitycheck.gstatic.com/generate_204"
#define INTERNET_CHECK_INTERVAL 5000

#define DEVICE_ID "device-1"
#define DEVICE_NAME "Cooler Monitor A1"
#define DEVICE_LOCATION "Cooler Room"
#define FIRMWARE_VERSION "1.0.0"
#define MDNS_HOSTNAME "upa"
#define MDNS_PORT 80
#define MDNS_SERVICE_PROTOCOL "tcp"

#define WIFI_TASK_STACK_SIZE 65536
#define WIFI_TASK_PRIORITY 1
#define WIFI_TASK_CORE 0
#define WIFI_TASK_CYCLE_MS 100

<<<<<<< HEAD
#define FIREBASE_API_KEY "AIzaSyCVZ8CKL4BwupFpdoSVVGX_2Y8qocU2fKQ"
#define FIREBASE_DATABASE_URL "https://six-project-ot-integrate-8b707-default-rtdb.asia-southeast1.firebasedatabase.app/"
#define FIREBASE_DATABASE_HOST "six-project-ot-integrate-8b707-default-rtdb.firebaseio.com"
#define FIREBASE_PROJECT_ID "six-project-ot-integrate-8b707"
=======
#define FIREBASE_API_KEY "AIzaSyBGAUAiNODhjm1AG9uH6Motf8nhS3Ohha0"
#define FIREBASE_DATABASE_URL "https://ot-upa-insight-default-rtdb.firebaseio.com/"
#define FIREBASE_DATABASE_HOST "ot-upa-insight-default-rtdb.firebaseio.com"
#define FIREBASE_PROJECT_ID "ot-upa-insight"
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
#define FIREBASE_AUTH_EMAIL "admin@gmail.com"
#define FIREBASE_AUTH_PASSWORD "admin123"
#define FIREBASE_AUTH_EXPIRE_PERIOD 3000
#define FIREBASE_ASYNC_QUEUE_LIMIT 50
#define FIREBASE_SYNC_INTERVAL_MS 5000
#define FIREBASE_MIN_SYNC_INTERVAL_MS 500
#define FIREBASE_CHANGE_DETECT true
#define FIREBASE_ERROR_LOG_INTERVAL_MS 5000
#define FIREBASE_EVENT_LOG_INTERVAL_MS 5000
#define FIREBASE_STATUS_LOG_INTERVAL_MS 15000
#define FIREBASE_DEBUG_LOG_INTERVAL_MS 15000
#define FIREBASE_RESULT_LOG_INTERVAL_MS 15000
#define FIREBASE_STATUS_UPDATE_TIMEOUT_MS 10000

#define RTDB_PATH_STATUS "/projects/UPACoolerMonitor/devices/%s/status"
#define RTDB_PATH_INFO "/projects/UPACoolerMonitor/devices/%s/info"
#define RTDB_PATH_CONTROL "/projects/UPACoolerMonitor/devices/%s/control"
#define FIRESTORE_COLLECTION_HISTORY "projects/cooler-monitor/history"
#define DEVICE_INFO_TIMEOUT_MS 30000
#define DEVICE_INFO_RETRY_MS 15000

#define CONTROL_MIN_PULSE_INTERVAL_MS 500

#define MAX_TIMESTAMP_SEC 0x3afff4417f
#define MAX_TIMESTAMP_NANO 0x3b9ac9ff
#define TIMESTAMP_FORMAT "%Y-%m-%dT%H:%M:%S"
#define TIMESTAMP_BUF_SIZE 80

#define NTP_SERVER "pool.ntp.org"
#define NTP_GMT_OFFSET_SEC 0
#define NTP_DAYLIGHT_OFFSET_SEC 0
#define MIN_VALID_EPOCH 1700000000

#define MS_PER_SEC 1000
#define NANOS_PER_SEC 1000000000.0f

#endif
