#define ENABLE_USER_AUTH
#define ENABLE_DATABASE

#include <FirebaseClient.h>
#include <WiFiConnectionManager.h>
#include "ExampleFunctions.h"

#define API_KEY "AIzaSyAW9KbhpZXz5A7Vha7PA8IcHo9m58jfMgc"
#define USER_EMAIL "admin@gmail.com"
#define USER_PASSWORD "admin123"
#define DATABASE_URL "https://ot-upa-insight-testing-default-rtdb.firebaseio.com"

WiFiConnectionManager wifiManager;
WiFiConnectionManager::Config wifiConfig;

SSL_CLIENT ssl_client;

using AsyncClient = AsyncClientClass;
AsyncClient aClient(ssl_client);

UserAuth user_auth(API_KEY, USER_EMAIL, USER_PASSWORD, 3000);
FirebaseApp app;
RealtimeDatabase Database;

bool firebaseInitialized = false;
bool taskDone = false;

void setup()
{
    Serial.begin(115200);

    wifiConfig.apName = "OT-UPA-Insight-Setup";
    wifiConfig.configPortalTimeoutSec = 180;
    wifiConfig.internetCheckIntervalMs = 5000;

    wifiManager.onWiFiConnect([]() { Serial.println("WiFi connected"); });
    wifiManager.onWiFiDisconnect([]() { Serial.println("WiFi disconnected"); });
    wifiManager.onInternetAvailable([]() { Serial.println("Internet available"); });
    wifiManager.onInternetLost([]() { Serial.println("Internet lost"); });
    wifiManager.onConfigModeStart([](String ssid) { Serial.println(String("Config portal: ") + ssid); });
    wifiManager.onConfigModeEnd([]() { Serial.println("Config portal closed"); });

    wifiManager.begin(wifiConfig);
}

void loop()
{
    wifiManager.loop();

    if (!firebaseInitialized)
    {
        if (wifiManager.isWiFiConnected() && wifiManager.isInternetConnected())
        {
            set_ssl_client_insecure_and_buffer(ssl_client);
            initializeApp(aClient, app, getAuth(user_auth), auth_debug_print, "authTask");
            app.getApp<RealtimeDatabase>(Database);
            Database.url(DATABASE_URL);
            firebaseInitialized = true;
        }
        return;
    }

    app.loop();

    if (app.ready() && wifiManager.isInternetConnected() && !taskDone)
    {
        taskDone = true;

        bool setOk = Database.set<String>(aClient, "/examples/FirebaseUsage/message", "Hello from device");
        if (setOk)
            Serial.println("RTDB set ok");
        else
            Firebase.printf("RTDB set error: %s (%d)\n", aClient.lastError().message().c_str(), aClient.lastError().code());

        String value = Database.get<String>(aClient, "/examples/FirebaseUsage/message");
        if (aClient.lastError().code() == 0)
            Serial.println(value);
        else
            Firebase.printf("RTDB get error: %s (%d)\n", aClient.lastError().message().c_str(), aClient.lastError().code());
    }
}
