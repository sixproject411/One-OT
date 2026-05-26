#include <WiFi.h>
#include <HTTPClient.h>

void setup() {
  Serial.begin(115200);
  delay(1000);

  printHeader();

  runWifiConnect();
  runWifiScan();
  runDnsTest();
  runInternetCheck();
  runLatencyTest();
  printVerdict();
}

void loop() {
}
