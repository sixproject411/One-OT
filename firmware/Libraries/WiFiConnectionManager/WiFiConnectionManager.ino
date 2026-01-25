#include "WiFiConnectionManager.h"

WiFiConnectionManager wifiManager;

#define LED_PIN 2
#define TRIGGER_PIN 0

void setup() {
    Serial.begin(115200);
    
    pinMode(LED_PIN, OUTPUT);
    pinMode(TRIGGER_PIN, INPUT_PULLUP);

    WiFiConnectionManager::Config config;
    config.apName = "MyRobustDevice";
    config.apPassword = "password123";
    config.internetCheckIntervalMs = 5000;
    config.maxDisconnectMsBeforePortal = 60000; 

    wifiManager.onWiFiConnect([](){
        Serial.println("EVENT: WiFi Connected");
    });

    wifiManager.onWiFiDisconnect([](){
        Serial.println("EVENT: WiFi Disconnected");
        digitalWrite(LED_PIN, LOW);
    });

    wifiManager.onInternetAvailable([](){
        Serial.println("EVENT: Internet Available");
        digitalWrite(LED_PIN, HIGH);
    });

    wifiManager.onInternetLost([](){
        Serial.println("EVENT: Internet Lost");
        digitalWrite(LED_PIN, LOW);
    });

    wifiManager.onConfigModeStart([](String ip){
        Serial.println("EVENT: Config Mode Started at " + ip);
    });

    wifiManager.onConfigModeEnd([](){
        Serial.println("EVENT: Config Mode Ended");
    });

    wifiManager.begin(config);
}

void loop() {
    wifiManager.loop();

    if (digitalRead(TRIGGER_PIN) == LOW) {
        delay(50);
        if (digitalRead(TRIGGER_PIN) == LOW) {
            Serial.println("Button Pressed: Starting Config Portal");
            wifiManager.startConfigPortal();
            while(digitalRead(TRIGGER_PIN) == LOW); 
        }
    }

    static unsigned long lastPrint = 0;
    if (millis() - lastPrint > 2000) {
        lastPrint = millis();
        Serial.printf("Status: WiFi=%d, Internet=%d, IP=%s\n", 
            wifiManager.isWiFiConnected(), 
            wifiManager.isInternetConnected(), 
            wifiManager.getDeviceIP().c_str());
    }
}
