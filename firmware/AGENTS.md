# AGENTS.md — Firmware Subtree Agent Guide

**Scope:** This guide applies to all work inside the `firmware/` subtree of OT-UPA-Insight. It covers Arduino/embedded-specific rules, file boundaries, and agent constraints. Do not duplicate root AGENTS.md guidance here.

> **See `/AGENTS.md` at the project root for repo-wide rules and verification commands.**

---

## Directory Boundaries

- **Device subprojects** (e.g., `UPATrayWatcher/`, `UPACoolerMonitor/`, `UPAEnergyMonitoring/`):
  - Safe to edit `.ino`, `.h`, `.cpp` files inside each device version folder.
  - Each device project must follow Arduino folder/file rules (see below).
- **Drivers/**: Only add new driver installers if needed. Do not modify or delete existing drivers.
- **Libraries/**: **READ-ONLY**. Never modify vendored or third-party code. Only add new libraries if required, following Arduino library structure. Never edit or patch existing libraries here.

---

## Arduino File Structure Rules

- **Main .ino file:**
  - The main `.ino` file **must match the folder name** (e.g., `MyProject/MyProject.ino`).
  - All `.ino` files for a project must be in the same folder as the main `.ino`.
  - **NEVER place .ino files in subfolders** or outside the main project folder.
- **.h/.cpp files:**
  - Can be organized in subfolders within the device project.
- **Pitfall:**
  - If the main `.ino` does not match the folder name, the Arduino IDE will refuse to open the project.

---

## Arduino Preprocessing Constraints

- All `.ino` files in a project folder are concatenated in a specific order:
  1. Main `.ino` (matching folder name) is always first.
  2. Other `.ino` files follow in alphabetical order.
- Arduino automatically adds `#include <Arduino.h>` if missing.
- Function prototypes are auto-generated for all functions in `.ino` files.
- Arduino wraps code with a `main()` function; do not define your own `main()`.

---

## Library Inclusion Rules

- **Library includes must be in a `.ino` file** for Arduino IDE to detect and link them.
- Including libraries only in `.cpp` files will NOT work (they will not be linked).
- It is valid to include libraries in `.h` files if those headers are included by a `.ino`.
- When adding a new library:
  - Place it in `firmware/Libraries/` using standard Arduino library structure.
  - Do **not** modify or patch vendored libraries—treat as read-only.

---

## Build & Run

- Each device project is built and uploaded using the Arduino IDE.
- No global build scripts exist; follow per-device instructions if present.

---

## Summary of Pitfalls

- **NEVER include or reference `.ino` files from outside the main project folder.**
- **NEVER edit files in `Libraries/` unless adding a new library.**
- **Main `.ino` must match folder name.**
- **Library includes must be in `.ino` or `.h` (not `.cpp`).**

---

**When in doubt, check `firmware/arduino-rules.md` for authoritative rules.**
