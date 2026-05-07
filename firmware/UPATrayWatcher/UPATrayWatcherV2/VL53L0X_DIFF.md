# VL53L0X Differences vs Library Examples

This note documents where `UPATrayWatcherV2` intentionally differs from the official VL53L0X library examples.

## Library Example (Continuous.ino)

- `sensor.setTimeout(500)` once before `sensor.init()`
- `sensor.startContinuous()` (back-to-back mode, period_ms = 0)
- No timing budget changes
- No retry or bus recovery logic
- Uses default `Wire` bus
- No I2C idle preflight checks

## Project Implementation (UPATrayWatcherV2)

### 1. Continuous mode timing

- Example: `sensor.startContinuous()` (back-to-back)
- Project: `sensor.startContinuous(VL53L0X_CONTINUOUS_PERIOD_MS)` (timed mode, default 100ms)

### 2. Timing budget override

- Example: no call to `setMeasurementTimingBudget()`
- Project: `setMeasurementTimingBudget(VL53L0X_TIMING_BUDGET_US)` (default 50ms)

### 3. Init failure handling

- Example: `while (1) {}` on init failure
- Project: retry 2x with `clearI2CBusAggressive()` before giving up

### 4. I2C bus selection

- Example: default `Wire` bus
- Project: explicit bus via `sensor.setBus(&bus)` for dual I2C buses

### 5. I2C idle preflight

- Example: no preflight check before `readRangeContinuousMillimeters()`
- Project: `isI2CBusIdle()` check before every read

### 6. I2C recovery layer

- Example: none
- Project: per-bus recovery thresholds, retries, and disable on repeated failures

## Notes

- The project follows the library API (same methods and signatures), but adds production hardening.
- If you want 100% identical behavior to the example, remove the differences above.
