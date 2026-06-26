# Tray Watcher Button Task Design

## Goal

Move Tray Watcher V5 Node, Bridge, and Repeater button/LED/config-portal housekeeping out of `loop()` into a dedicated FreeRTOS task so long-running mesh/Firebase work cannot make physical button handling unreliable.

## Scope

- Device targets: `UPATrayWatcherV5Node`, `UPATrayWatcherV5Bridge`, `UPATrayWatcherV5Repeater`.
- Keep existing button semantics unchanged: 5s portal entry/exit, 10s factory reset, LED blink feedback.
- Keep existing portal guard in each `loop()` so mesh/Firebase/runtime code does not run when config portal is active.
- Add `disableCore1WDT()` to Bridge and Repeater for parity with Node.
- Do not add shared headers or change Arduino project structure.

## Architecture

Each device keeps its local `ConfigPortal.ino` state machine and adds a local `buttonTask()` in the same file. `setup()` starts the task pinned to Core 0 with stack 4096 and priority 1. The task polls every 10ms, calls `handleConfigButton(now)`, and runs `updateConfigLed(now)` plus `updateConfigPortal(now)` when portal mode is active.

Main `loop()` stops calling button/LED/portal functions. It only keeps `if (configPortalActive()) return;` before normal runtime work.

## Data Flow

- Physical button GPIO14 is read by `buttonTask()` only.
- LED GPIO27 is written by `buttonTask()` only.
- Portal DNS/restart timer runs from `buttonTask()` only.
- Mesh, Firebase, sensors, relays, and serial input stay in the existing Arduino `loop()`.

## Risks And Mitigations

- Shared booleans between task and loop are simple ESP32 scalar values and existing code already uses this style.
- HTTP callbacks can also schedule restart; writes are simple and idempotent.
- `ESP.restart()` is safe from either core.
- Stack size 4096 is intentionally conservative for DNS processing and serial logs.

## Verification

- Static diff review for all three device projects.
- Search to confirm `handleConfigButton()` is no longer called from any main `loop()`.
- Arduino IDE compile is required for final firmware verification because repo has no CLI firmware build script.
