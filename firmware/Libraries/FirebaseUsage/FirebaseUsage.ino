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
unsigned long lastRunMs = 0;
const unsigned long intervalMs = 5000;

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

    if (app.ready() && wifiManager.isInternetConnected() && millis() - lastRunMs >= intervalMs)
    {
        lastRunMs = millis();

        int intValue = random(0, 100000);
        bool boolValue = random(0, 2) == 1;
        float floatValue = static_cast<float>(random(0, 100000)) / 100.0f;
        double doubleValue = static_cast<double>(random(0, 1000000)) / 1000.0;
        String stringValue = String("value-") + String(random(0, 100000));

        JsonWriter writer;
        object_t json, obj1, obj2;
        writer.create(obj1, "int", intValue);
        writer.create(obj2, "string", stringValue);
        writer.join(json, 2, obj1, obj2);

        bool okString = Database.set<String>(aClient, "/examples/FirebaseUsage/string", stringValue);
        bool okInt = Database.set<int>(aClient, "/examples/FirebaseUsage/int", intValue);
        bool okBool = Database.set<bool>(aClient, "/examples/FirebaseUsage/bool", boolValue);
        bool okFloat = Database.set<number_t>(aClient, "/examples/FirebaseUsage/float", number_t(floatValue, 2));
        bool okDouble = Database.set<number_t>(aClient, "/examples/FirebaseUsage/double", number_t(doubleValue, 3));
        bool okJson = Database.set<object_t>(aClient, "/examples/FirebaseUsage/json", json);

        if (!(okString && okInt && okBool && okFloat && okDouble && okJson))
            Firebase.printf("RTDB set error: %s (%d)\n", aClient.lastError().message().c_str(), aClient.lastError().code());
        else
            Serial.println("RTDB set ok");

        String getStringValue = Database.get<String>(aClient, "/examples/FirebaseUsage/string");
        if (aClient.lastError().code() == 0)
            Serial.println(getStringValue);
        else
            Firebase.printf("RTDB get error: %s (%d)\n", aClient.lastError().message().c_str(), aClient.lastError().code());

        int getIntValue = Database.get<int>(aClient, "/examples/FirebaseUsage/int");
        if (aClient.lastError().code() == 0)
            Serial.println(getIntValue);
        else
            Firebase.printf("RTDB get error: %s (%d)\n", aClient.lastError().message().c_str(), aClient.lastError().code());

        bool getBoolValue = Database.get<bool>(aClient, "/examples/FirebaseUsage/bool");
        if (aClient.lastError().code() == 0)
            Serial.println(getBoolValue ? "true" : "false");
        else
            Firebase.printf("RTDB get error: %s (%d)\n", aClient.lastError().message().c_str(), aClient.lastError().code());

        float getFloatValue = Database.get<float>(aClient, "/examples/FirebaseUsage/float");
        if (aClient.lastError().code() == 0)
            Serial.println(getFloatValue, 2);
        else
            Firebase.printf("RTDB get error: %s (%d)\n", aClient.lastError().message().c_str(), aClient.lastError().code());

        double getDoubleValue = Database.get<double>(aClient, "/examples/FirebaseUsage/double");
        if (aClient.lastError().code() == 0)
            Serial.println(getDoubleValue, 3);
        else
            Firebase.printf("RTDB get error: %s (%d)\n", aClient.lastError().message().c_str(), aClient.lastError().code());

        String getJsonValue = Database.get<String>(aClient, "/examples/FirebaseUsage/json");
        if (aClient.lastError().code() == 0)
            Serial.println(getJsonValue);
        else
            Firebase.printf("RTDB get error: %s (%d)\n", aClient.lastError().message().c_str(), aClient.lastError().code());
    }
}
