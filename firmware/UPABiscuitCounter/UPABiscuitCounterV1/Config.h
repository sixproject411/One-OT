#ifndef CONFIG_H
#define CONFIG_H

#define WATCHDOG_TIMEOUT 30
#define SENSOR_PIN 27
#define DISPLAY_CLK_PIN 32
#define DISPLAY_DIO_PIN 33
#define SERVO_PIN 13
#define BAUDRATE 115200
#define SERIAL_BUFFER_SIZE 128

#define WIFI_AP_NAME "BiscuitCounter"
#define WIFI_AP_PASSWORD ""
#define WIFI_CONFIG_TIMEOUT 300

#define FIREBASE_API_KEY "AIzaSyBPkdE39fKd8PUzJeJIBngvFL_hC4ZJ2Pc"
#define FIREBASE_DATABASE_URL "https://ot-biscuitcounter-default-rtdb.firebaseio.com/"
#define FIREBASE_USER_EMAIL "admin@gmail.com"
#define FIREBASE_USER_PASSWORD "admin123"
#define FIREBASE_AUTH_EXPIRE 3600

#define DEVICE_ID "device-1"

#define DEFAULT_COUNT_THRESHOLD 350
#define DEFAULT_SERVO_HOME_ANGLE 0
#define DEFAULT_SERVO_SORT_ANGLE 180
#define DEFAULT_SENSOR_DEBOUNCE_MS 35
#define DEFAULT_DISPLAY_BRIGHTNESS 15

// Character to 7-segment mapping for TM1637 display (XGFEDCBA format)
static const uint8_t charSegments[26] = {
  0b01110111,  // A: F+E+D+C+G
  0b01111100,  // B: E+F+G+C
  0b00111001,  // C: E+D+A
  0b01011110,  // D: G+E+C+B
  0b01111001,  // E: E+D+G+F+A
  0b01110001,  // F: F+G+E+A
  0b00111101,  // G: A+F+G+E+D
  0b01110100,  // H: F+E+G+C
  0b00000110,  // I: F+C
  0b00001110,  // J: E+C+B
  0b01110101,  // K: F+E+G+C
  0b00111000,  // L: E+D+F
  0b01010101,  // M: A+F+B+E
  0b01010100,  // N: E+F+C
  0b00111111,  // O: A+B+C+D+E+F
  0b01110011,  // P: F+E+A+B+G
  0b00110111,  // Q: A+B+G+E+C
  0b01010000,  // R: E+G
  0b01101101,  // S: A+F+G+C+D
  0b01111000,  // T: G+D+E
  0b00111110,  // U: E+D+C+F+B
  0b00111110,  // V: sama dengan U
  0b01011101,  // W: B+E+F+D+G
  0b01110110,  // X: B+G+E+C
  0b01101110,  // Y: B+G+E+C+F
  0b01011011   // Z: A+G+E+D
};

#endif