// ============================================
// WiFi Credentials
// ============================================
#define WIFI_SSID "Project OT Pandaan"
#define WIFI_PASSWORD "qwertyuiop"

// ============================================
// Test Targets
// ============================================
#define TARGET_DNS_1 "google.com"
<<<<<<< HEAD
#define TARGET_DNS_2 "six-project-ot-integrate-8b707-default-rtdb.firebaseio.com"
#define TARGET_HTTP "http://clients3.google.com/generate_204"
#define TARGET_FIREBASE "https://six-project-ot-integrate-8b707-default-rtdb.asia-southeast1.firebasedatabase.app/.json?shallow=true"
=======
#define TARGET_DNS_2 "ot-upa-insight-default-rtdb.firebaseio.com"
#define TARGET_HTTP "http://clients3.google.com/generate_204"
#define TARGET_FIREBASE "https://ot-upa-insight-default-rtdb.firebaseio.com/.json?shallow=true"
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)

// ============================================
// Test Parameters
// ============================================
#define WIFI_CONNECT_TIMEOUT_MS 30000
#define HTTP_TIMEOUT_MS 5000
#define LATENCY_SAMPLE_COUNT 5
#define SCAN_INTERVAL_MS 200

// ============================================
// Globals
// ============================================
unsigned long wifiConnectStartMs = 0;
unsigned long wifiConnectDurationMs = 0;
bool wifiConnected = false;
String wifiIP = "";
int wifiRSSI = 0;
uint8_t wifiChannel = 0;

int scanResultCount = 0;
float httpLatencies[LATENCY_SAMPLE_COUNT];
int httpSampleCount = 0;
bool internetReachable = false;
bool firebaseReachable = false;
