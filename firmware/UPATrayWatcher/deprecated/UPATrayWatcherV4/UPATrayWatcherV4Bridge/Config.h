#ifndef CONFIG_H
#define CONFIG_H

#define DEFAULT_MESH_PREFIX "UPA-TrayWatcher"
#define DEFAULT_MESH_PASSWORD "12345678"
#define DEFAULT_MESH_PORT 5555
#define DEFAULT_MESH_CHANNEL 2
#define BRIDGE_CHANNEL_FROM_ROUTER

#define DEFAULT_STATION_SSID "Project OT Pandaan"
#define DEFAULT_STATION_PASSWORD "qwertyuiop"
// #define DEFAULT_STATION_SSID "TP_Link_552"
// #define DEFAULT_STATION_PASSWORD "56329889"
// #define DEFAULT_STATION_SSID "S22"
// #define DEFAULT_STATION_PASSWORD "00000000"
// #define DEFAULT_STATION_SSID "A71"
// #define DEFAULT_STATION_PASSWORD "00000000"
// #define DEFAULT_STATION_SSID "INDIHOME"
// #define DEFAULT_STATION_PASSWORD "BukanGratisan"

<<<<<<< HEAD
#define FIREBASE_API_KEY "AIzaSyCVZ8CKL4BwupFpdoSVVGX_2Y8qocU2fKQ"
#define FIREBASE_DATABASE_URL "https://six-project-ot-integrate-8b707-default-rtdb.asia-southeast1.firebasedatabase.app/"
#define FIREBASE_PROJECT_ID "six-project-ot-integrate-8b707"
=======
#define FIREBASE_API_KEY "AIzaSyBGAUAiNODhjm1AG9uH6Motf8nhS3Ohha0"
#define FIREBASE_DATABASE_URL "https://ot-upa-insight-default-rtdb.firebaseio.com/"
#define FIREBASE_PROJECT_ID "ot-upa-insight"
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
#define FIREBASE_AUTH_EMAIL "admin@gmail.com"
#define FIREBASE_AUTH_PASSWORD "admin123"
#define FIREBASE_AUTH_EXPIRE_PERIOD 3000
#define FIREBASE_ASYNC_QUEUE_LIMIT 50
#define FIREBASE_CONTROL_POLL_MS 2000UL

#define FIRESTORE_PROJECT_PREFIX "tray-watcher"

#define ACK_TIMEOUT_MS 5000UL
#define ACK_MAX_RETRY 2

#define SERIAL_BAUD 115200

#endif
