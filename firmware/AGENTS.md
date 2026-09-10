# AGENTS.md: Firmware Subtree Agent Guide

**Scope:** This guide applies to all work inside the `firmware/` subtree. It covers Arduino/embedded rules, file boundaries, and agent constraints. Do not duplicate root guidance here.

> **See `../../AGENTS.md` at the project root for repo-wide rules and verification.**
> **See `README.md` in this folder for device map and quick start.**
> **See `arduino-rules.md` for full Arduino preprocessing spec (743 lines).**

---

## Device Map

| Device | Active version | Roles | Path |
|--------|---------------|-------|------|
| UPATrayWatcher | V5 | Bridge, Node, Repeater | `firmware/UPATrayWatcher/UPATrayWatcherV5/` |
| UPACoolerMonitor | V4 | Bridge, Node, Repeater | `firmware/UPACoolerMonitor/UPACoolerMonitorV4/{Bridge,Node,Repeater}/` |
| UPABiscuitCounter | V1-V3 | single | `firmware/deprecated/UPABiscuitCounter/` plus nested `deprecated/` |
| UPAEnergyMonitoring | V0-V1 | single | `firmware/deprecated/UPAEnergyMonitoring/` plus nested `deprecated/` |

`firmware/UPATrayWatcher/UPATrayWatcherV5/README.md` holds pin, mesh, and RTDB detail. `firmware/UPATrayWatcher/UPATrayWatcherV5/IK_OPERATOR.md` holds operator steps. `firmware/UPACoolerMonitor/docs/` holds WiFi flowcharts.

---

## Directory Boundaries

- **Active device folders** `firmware/UPATrayWatcher/UPATrayWatcherV5/{UPATrayWatcherV5Bridge,UPATrayWatcherV5Node,UPATrayWatcherV5Repeater}` and `firmware/UPACoolerMonitor/UPACoolerMonitorV4/{Bridge,Node,Repeater}`: Safe to edit `.ino`, `.h`, `.cpp` inside each role folder. Follow Arduino file rules below.
- **Deprecated**: `firmware/deprecated/`, `firmware/UPATrayWatcher/deprecated/`, and `firmware/UPACoolerMonitor/deprecated/`: Do not edit unless you migrate a fix to active V5/V4. Treat as archive.
- **Libraries**: `UPATrayWatcher/libraries/` and `UPACoolerMonitor/libraries/` plus `firmware/libraries/` if present: **READ-ONLY**. Never edit vendored code. Add a new library only with standard Arduino library layout. Never patch existing ones.
- **Docs and testing**: `firmware/UPATrayWatcher/docs/` `firmware/UPACoolerMonitor/docs/` `firmware/UPATrayWatcher/testing/`: Safe to add test scenarios and flowcharts. Do not move device `.ino` into these folders.
- **Drivers**: `firmware/deprecated/USBDrivers/`: Add new driver installers only. Do not delete existing ones.
- **Web boundary**: Never import `firmware/` into the web app. Web and firmware build separately.

---

## Arduino File Structure Rules

- **Main `.ino` matches folder**: `MyProject/MyProject.ino`: Arduino IDE refuses to open if names differ `arduino-rules.md:20-35`.
- **All `.ino` in one folder**: Put helper `.ino` beside the main `.ino`. Never place `.ino` in subfolders `arduino-rules.md:37-52`.
- **`.h` and `.cpp` may use subfolders**: `src/MyClass.h` and `src/MyClass.cpp` are fine `arduino-rules.md:54-62`.
- **Pitfall**: A folder rename without renaming the main `.ino` breaks the sketch. Fix both.

---

## Arduino Preprocessing Constraints

- All `.ino` files in a role folder concatenate: main `.ino` first, then others alphabetically `arduino-rules.md:64-75` and `arduino-rules.md:81-84`.
- Arduino adds `#include <Arduino.h>` if you omit it.
- Function prototypes generate for functions in `.ino`; complex signatures may need manual prototypes `arduino-rules.md:120-150` and `arduino-rules.md:347-360`.
- Arduino supplies the sketch entry point around `setup()` and `loop()`; do not define your own `main()` `arduino-rules.md:162-175`.

---

## Library Inclusion Rules

- **Include from `.ino`**: Library `#include <Wire.h>` should appear in a `.ino` file so the IDE detects it `arduino-rules.md:187-216`.
- **Include from `.h` is ok**: A header may include `<Wire.h>` if the include chain is traceable from `.ino` `arduino-rules.md:218-258`.
- **Do not include only from `.cpp`**: An include that lives only in `.cpp` will not link.
- **Mesh variant**: V5 uses `UPAMesh`, older V2-V3 use `painlessMesh`. Keep the variant that the active version already uses.

---

## Build and Run

- Each role builds separately in Arduino IDE 2.x with board `esp32:esp32:esp32`. No global build script exists.
- CLI alternative:

```bash
arduino-cli compile --fqbn esp32:esp32:esp32 firmware/UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Node
arduino-cli upload -p /dev/ttyUSB0 --fqbn esp32:esp32:esp32 firmware/UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Node
```

- LittleFS portal: each role has `data/` (index.html, style.css). Rebuild images after you edit `data/`:

```bash
python3 firmware/UPATrayWatcher/UPATrayWatcherV5/generate_littlefs_images.py
```

This creates `.littlefs.bin` per role with `min_spiffs` partition. Flash LittleFS if the portal looks stale.

- NVS persists `bridgeDevId` and `did` across flashes. Change via portal, `SET CONFIG bridgeDevId bridge-0`, or factory reset (hold config button 10s).

---

## When to Read What

| Task | Read first |
|------|-----------|
| Add device or flash | `README.md` (this folder) for map and pin summary |
| Edit V5 pin or sensor logic | `firmware/UPATrayWatcher/UPATrayWatcherV5/README.md` for full hardware and slot detail |
| Operator steps or alarm meaning | `firmware/UPATrayWatcher/UPATrayWatcherV5/IK_OPERATOR.md` |
| WiFi or Firebase retry logic | `firmware/UPACoolerMonitor/docs/02_WIFI_FIREBASE_FLOWCHART.md` and `firmware/UPATrayWatcher/docs/` |
| Unsure about `.ino` concat order or include chain | `arduino-rules.md` |

---

## Summary of Pitfalls

- **NEVER include or reference `.ino` from outside the role folder.**
- **NEVER edit files in `libraries/` unless you add a new library.**
- **Main `.ino` must match folder name.**
- **Library includes must be in `.ino` or `.h`, not `.cpp` alone.**
- **Never move `.ino` into subfolders or `docs/`.**

---

## Working Agreement

- **Always**: Keep `.ino` files flat beside the main file. Keep globals in the main file when you need cross-file access without `extern`.
- **Ask first**: Change mesh channel, port, or prefix; change `Config.h` Firebase credentials; move a role folder.
- **Never**: Edit vendored libraries, import firmware into the web app, or flash a deprecated version to production without review.
