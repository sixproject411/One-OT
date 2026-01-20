# OT-TrayWatcher

**Intelligent Tray Monitoring System for Industrial Production Lines**

A robust ESP32-based firmware that monitors tray placement and triggers audible alarms when trays remain stationary beyond configured timeout periods. Designed for production environments where tray dwell time needs active monitoring.

---

## 🎯 Overview

**OT-TrayWatcher** detects when a tray is placed on a sensor and automatically starts a timer. If the tray remains in place longer than the configured timeout (default: 5 minutes), an alarm sounds to alert operators. The system automatically resets when the tray is removed.

### Key Features

- ✅ **Real-time Detection** - Instant tray placement/removal detection using digital sensor
- ✅ **Configurable Timeout** - Easily adjustable timeout period (default: 5 minutes)
- ✅ **Audible Alarm** - Beeping pattern (1-second intervals) when timeout exceeded
- ✅ **Auto-Reset** - Automatic timer reset on tray removal
- ✅ **Non-Blocking** - Responsive operation using `millis()` timing
- ✅ **Serial Monitoring** - Debug output for system status tracking
- ✅ **Event-Driven** - Callback-based sensor handling with debouncing
- ✅ **Modular Code** - Clean separation of sensor, hardware, and config modules

---

## 📦 Hardware Requirements

| Component | Quantity | Specification |
|-----------|----------|---------------|
| ESP32 DOIT DevKit V1 | 1 | 30-pin version (main controller) |
| Digital Sensor | 1 | IR proximity sensor, limit switch, or similar (3.3V compatible) |
| Active Buzzer | 1 | 3.3V or 5V piezo buzzer |
| Jumper Wires | As needed | Male-female connectors |
| Breadboard | 1 | For prototyping (optional) |
| Power Supply | 1 | USB (micro-USB) or 5V adapter |

### Pin Configuration

| Pin | Function | Description |
|-----|----------|-------------|
| **GPIO 16** | Sensor Input | Digital sensor output (HIGH = tray detected) |
| **GPIO 17** | Buzzer Output | Active buzzer control |

---

## 🚀 Quick Start

### 1. Installation

```bash
# Clone the repository
git clone https://github.com/your-org/OT-TrayWatcher.git

# Open in Arduino IDE
# File > Open > TrayWatcherFirmwareV1/TrayWatcherFirmwareV1.ino
```

### 2. Install ESP32 Board Support

**Arduino IDE:**
1. File > Preferences
2. Additional Board Manager URLs:
   ```
   https://dl.espressif.com/dl/package_esp32_index.json
   ```
3. Tools > Board > Boards Manager
4. Search "ESP32" → Install "ESP32 by Espressif Systems"
5. Select: Tools > Board > DOIT ESP32 DEVKIT V1

### 3. Install Dependencies

**EasyButton Library:**
- Arduino IDE: Sketch > Include Library > Manage Libraries
- Search: "EasyButton"
- Install: Version 2.0.3 or later

### 4. Hardware Setup

```
ESP32 DOIT DevKit V1     Digital Sensor
  3.3V ─────────────────  VCC
  GND  ─────────────────  GND
  GPIO 16 ───────────────  OUT

ESP32 DOIT DevKit V1     Buzzer
  GPIO 17 ───────────────  + (Positive)
  GND  ─────────────────  - (Negative)
```

### 5. Configure & Upload

Edit `TrayWatcherFirmwareV1/Config.h` to customize:

```cpp
#define SENSOR_PIN 16         // GPIO 16 (sensor)
#define BUZZER_PIN 17         // GPIO 17 (buzzer)
#define TIMEOUT_MS 300000     // Timeout: 5 minutes
#define BEEP_INTERVAL 1000    // Beep interval: 1 second
```

Upload to ESP32 and open Serial Monitor (115200 baud).

---

## 📂 Project Structure

```
OT-TrayWatcher/
├── README.md                          # This file - project overview
├── arduino-rules.md                   # Comprehensive Arduino programming guide (744 lines)
├── Libraries/
│   └── EasyButton/                   # Button/sensor library with debouncing
│       ├── src/                      # Library source code
│       └── examples/                 # 9 usage examples
└── TrayWatcherFirmwareV1/            # Main firmware
    ├── README.md                     # Detailed firmware documentation (270 lines)
    ├── TrayWatcherFirmwareV1.ino     # Main file: setup(), loop(), globals
    ├── Config.h                       # Hardware configuration constants
    ├── Sensor.ino                     # Sensor initialization & callbacks
    └── Hardware.ino                   # Buzzer control & alarm logic
```

### File Descriptions

| File | Purpose | Lines |
|------|---------|-------|
| `TrayWatcherFirmwareV1.ino` | Entry point, main loop, global variables | 32 |
| `Config.h` | Centralized hardware configuration | 10 |
| `Sensor.ino` | Sensor event handling & state management | 30 |
| `Hardware.ino` | Buzzer control & non-blocking alarm pattern | 29 |

---

## 🔧 How It Works

### State Machine

```
┌─────────────────┐
│  IDLE           │  ← No tray detected
│  (Wait for tray)│
└────────┬─────────┘
         │ Tray placed (sensor HIGH)
         ▼
┌─────────────────────────┐
│  MONITORING             │  ← Timer started (record placementTime)
│  (Check elapsed time)   │
└────────┬─────────────────┘
         │
   ┌─────┴──────┐
   │ Timeout?   │
   └─────┬──────┘
         │ YES (elapsed > TIMEOUT_MS)
         ▼
┌─────────────────────────┐
│  ALARM                  │  ← Buzzer beeping (every 1s)
│  (Beep until removed)   │
└────────┬─────────────────┘
         │ Tray removed (sensor LOW)
         ▼
┌─────────────────┐
│  IDLE           │  ← Reset timer, stop alarm
└─────────────────┘
```

### Timing Example

```
Time:     0s          300s (5 min)         →
Tray:     ─────┐                    ┌──────
          HIGH │      DETECTED      │ LOW
Alarm:    OFF──┴────────────────────● ON (beep-beep-beep)
                                    ↑
                              Timeout reached
```

---

## 📊 Technical Highlights

### Non-Blocking Design

- **No `delay()` calls** - System remains responsive during alarm
- **`millis()` timing** - Precise non-blocking intervals
- **Event callbacks** - Clean sensor state transitions

### Code Quality

- ✅ **Modular architecture** - Sensor, hardware, config separation
- ✅ **Centralized configuration** - Single file for all constants
- ✅ **Event-driven** - Callback-based sensor handling
- ✅ **Built-in debouncing** - EasyButton library prevents false triggers
- ✅ **Serial debugging** - Real-time status monitoring
- ✅ **Memory efficient** - Minimal global state (7 variables)

---

## 📚 Documentation

### Comprehensive Guides

- **[Firmware README](TrayWatcherFirmwareV1/README.md)** - Complete documentation (270 lines)
  - Features & specifications
  - Wiring diagrams
  - Configuration guide
  - Troubleshooting (4 categories)
  - State machine & timing diagrams
  - Version history

- **[Arduino Rules](arduino-rules.md)** - Programming best practices (744 lines)
  - File structure requirements (12 rules)
  - Preprocessing pipeline
  - Library detection & inclusion
  - Variable scope & function declarations
  - Common pitfalls & solutions
  - Examples & best practices

### Quick Links

- [Hardware Setup](TrayWatcherFirmwareV1/README.md#wiring-diagram)
- [Configuration Guide](TrayWatcherFirmwareV1/README.md#configuration)
- [Troubleshooting](TrayWatcherFirmwareV1/README.md#troubleshooting)
- [Arduino Best Practices](arduino-rules.md#best-practices)

---

## 🔍 Usage Example

### Normal Operation

```
1. Power on system
2. Place tray → Serial: "Tray placed"
3. Timer starts counting (0 → 300,000 ms)
4. If removed before timeout:
   - Serial: "Tray removed"
   - Timer resets, alarm silent
5. If timeout exceeded:
   - Buzzer: "beep-beep-beep" (1s intervals)
   - Remove tray → alarm stops instantly
```

### Serial Monitor Output

```
Tray placed
[... 5 minutes pass ...]
[Alarm starts beeping]
Tray removed
[Alarm stops]
```

---

## 🛠️ Configuration Examples

### Common Timeout Values

Edit `TIMEOUT_MS` in `Config.h`:

| Timeout | Value (ms) | Use Case |
|---------|------------|----------|
| 3 minutes | `180000` | Quick turnaround |
| 5 minutes | `300000` | Default setting |
| 10 minutes | `600000` | Extended operations |
| 15 minutes | `900000` | Long process monitoring |

### Custom Beep Pattern

Edit `BEEP_INTERVAL` in `Config.h`:

```cpp
#define BEEP_INTERVAL 500   // Faster beep (0.5s intervals)
#define BEEP_INTERVAL 2000  // Slower beep (2s intervals)
```

---

## 🐛 Troubleshooting

| Issue | Solution |
|-------|----------|
| Sensor not detecting | Check wiring (VCC, GND, OUT), adjust sensitivity |
| Buzzer not sounding | Verify polarity (+/-), check GPIO 17 connection |
| Alarm never triggers | Increase timeout value, check Serial Monitor |
| False triggers | Adjust sensor position, increase debounce time |

**Full troubleshooting guide:** [TrayWatcherFirmwareV1/README.md#troubleshooting](TrayWatcherFirmwareV1/README.md#troubleshooting)

---

## 📝 Version History

| Version | Date | Changes |
|---------|------|---------|
| **1.0.1** | 2026-01-17 | Migrate to ESP32 DOIT DevKit V1 (GPIO 16/17, 115200 baud) |
| **1.0.0** | 2026-01-17 | Initial release (Arduino Uno) |

### Git History

```
cd019e8 - docs: add README for firmware
c60fbe4 - refactor: extract config to header
95ad7f1 - feat: add firmware and libraries
b69dcfd - Initial commit
```

---

## 🤝 Contributing

Contributions are welcome! Please follow these guidelines:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Follow [Arduino Rules](arduino-rules.md) for code structure
4. Commit with conventional commits (`feat:`, `fix:`, `docs:`)
5. Push to the branch (`git push origin feature/amazing-feature`)
6. Open a Pull Request

---

## 📄 License

This project is open source and available for personal and commercial use.

---

## 🙏 Credits

### Libraries Used

- **[EasyButton](https://github.com/evert-arias/EasyButton)** - Elegant button/sensor handling with debouncing

### Documentation

- Comprehensive Arduino preprocessing guide included ([arduino-rules.md](arduino-rules.md))
- Detailed firmware documentation ([TrayWatcherFirmwareV1/README.md](TrayWatcherFirmwareV1/README.md))

---

## 📧 Support

For issues, questions, or feature requests:

- Open an [Issue](https://github.com/your-org/OT-TrayWatcher/issues)
- Check [Documentation](TrayWatcherFirmwareV1/README.md)
- Review [Troubleshooting Guide](TrayWatcherFirmwareV1/README.md#troubleshooting)

---

**Built with ❤️ for industrial automation and production line monitoring**
