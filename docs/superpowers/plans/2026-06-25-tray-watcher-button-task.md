# Tray Watcher Button Task Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move V5 Node, Bridge, and Repeater physical button/LED/config-portal housekeeping into dedicated FreeRTOS tasks.

**Architecture:** Add identical `buttonTask()` functions inside each device `ConfigPortal.ino`. Start the task from each device `setup()` on Core 0, then remove button/LED/portal housekeeping from each `loop()` while preserving the portal guard.

**Tech Stack:** ESP32 Arduino, FreeRTOS `xTaskCreatePinnedToCore`, existing Arduino `.ino` multi-file projects.

## Global Constraints

- Do not edit `firmware/Libraries/`.
- Do not move `.ino` files or add shared `.ino` files outside device folders.
- Main `.ino` filenames must continue matching folder names.
- Keep button behavior and LED blink timings unchanged.
- No git commit unless user explicitly asks.

---

### Task 1: Node Button Task

**Files:**
- Modify: `firmware/UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Node/ConfigPortal.ino`
- Modify: `firmware/UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Node/UPATrayWatcherV5Node.ino`

**Interfaces:**
- Consumes: `handleConfigButton(unsigned long now)`, `configPortalActive()`, `updateConfigLed(unsigned long now)`, `updateConfigPortal(unsigned long now)`.
- Produces: `buttonTask(void *param)` used by `xTaskCreatePinnedToCore()`.

- [ ] Add `buttonTask()` after `updateConfigPortal()` in Node `ConfigPortal.ino`.
- [ ] Call `xTaskCreatePinnedToCore(buttonTask, "ButtonTask", 4096, NULL, 1, NULL, 0);` after `initConfigButton()` in Node `setup()`.
- [ ] Remove `handleConfigButton(now)` and portal update calls from Node `loop()`.
- [ ] Keep `if (configPortalActive()) return;` in Node `loop()`.

### Task 2: Bridge Button Task

**Files:**
- Modify: `firmware/UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Bridge/ConfigPortal.ino`
- Modify: `firmware/UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Bridge/UPATrayWatcherV5Bridge.ino`

**Interfaces:**
- Consumes same config-portal functions as Node.
- Produces same `buttonTask(void *param)`.

- [ ] Add `buttonTask()` after `updateConfigPortal()` in Bridge `ConfigPortal.ino`.
- [ ] Call `xTaskCreatePinnedToCore(buttonTask, "ButtonTask", 4096, NULL, 1, NULL, 0);` after `initConfigButton()` in Bridge `setup()`.
- [ ] Add `disableCore1WDT();` before mesh/Firebase runtime starts.
- [ ] Remove `handleConfigButton(nowMs)` and portal update calls from Bridge `loop()`.
- [ ] Keep `if (configPortalActive()) return;` in Bridge `loop()`.

### Task 3: Repeater Button Task

**Files:**
- Modify: `firmware/UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Repeater/ConfigPortal.ino`
- Modify: `firmware/UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Repeater/UPATrayWatcherV5Repeater.ino`

**Interfaces:**
- Consumes same config-portal functions as Node.
- Produces same `buttonTask(void *param)`.

- [ ] Add `buttonTask()` after `updateConfigPortal()` in Repeater `ConfigPortal.ino`.
- [ ] Call `xTaskCreatePinnedToCore(buttonTask, "ButtonTask", 4096, NULL, 1, NULL, 0);` after `initConfigButton()` in Repeater `setup()`.
- [ ] Add `disableCore1WDT();` before mesh runtime starts.
- [ ] Remove `handleConfigButton(now)` and portal update calls from Repeater `loop()`.
- [ ] Keep `if (configPortalActive()) return;` in Repeater `loop()`.

### Task 4: Verification

**Files:**
- Inspect all modified firmware files.

**Interfaces:**
- Consumes all previous task changes.
- Produces confidence that code compiles logically before Arduino IDE compile.

- [ ] Run text search for `handleConfigButton(` to confirm remaining calls are task-only.
- [ ] Run text search for `updateConfigPortal(` to confirm remaining calls are task-only.
- [ ] Review `git diff -- firmware/UPATrayWatcher/UPATrayWatcherV5`.
- [ ] Note that final compile/upload must be done in Arduino IDE because no repo firmware CLI build exists.
