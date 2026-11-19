#ifndef CONFIG_H
#define CONFIG_H

#define SERIAL_BAUD 115200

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
#define ACK_TIMEOUT_MS 5000
#define ACK_MAX_RETRY 2

#define WIFI_LED_PIN 2
#define WIFI_LED_ON_LEVEL HIGH
#define WIFI_LED_OFF_LEVEL LOW

#define MESH_PREFIX "UPAMesh"
#define MESH_PASSWORD "12345678"
#define MESH_PORT 5555
#define MESH_CHANNEL 1

#define STATION_SSID "INDIHOME"
#define STATION_PASSWORD "sayatidaktahu"

#define BRIDGE_ANNOUNCE_INTERVAL_MS 2000
#define MAX_DEVICES 10

#endif
