#ifndef CONFIG_H
#define CONFIG_H

#define MESH_PREFIX "UPA-TrayWatcher2"
#define MESH_PASSWORD "12345678"
#define MESH_PORT 5555
#define MESH_CHANNEL 11

// #define STATION_SSID "TP_Link_552"
// #define STATION_PASSWORD "56329889"
// #define STATION_SSID "A71"
// #define STATION_PASSWORD "00000000"
#define STATION_SSID "S22"
#define STATION_PASSWORD "00000000"

#define FIREBASE_API_KEY "AIzaSyBGAUAiNODhjm1AG9uH6Motf8nhS3Ohha0"
#define FIREBASE_DATABASE_URL "https://ot-upa-insight-default-rtdb.firebaseio.com/"
#define FIREBASE_PROJECT_ID "ot-upa-insight"
#define FIREBASE_AUTH_EMAIL "admin@gmail.com"
#define FIREBASE_AUTH_PASSWORD "admin123"
#define FIREBASE_AUTH_EXPIRE_PERIOD 3000
#define FIREBASE_ASYNC_QUEUE_LIMIT 50
#define FIREBASE_CONTROL_POLL_MS 2000UL

#define ACK_TIMEOUT_MS 5000UL
#define ACK_MAX_RETRY 2

#define SERIAL_BAUD 115200

#endif
