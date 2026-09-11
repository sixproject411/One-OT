# Power Device Simulator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add repeatable command-line simulated power meter for Power Monitoring dashboard QA.

**Architecture:** `scripts/simulate-power-device.ts` initializes Firebase client from `.env.local`, writes immutable simulator metadata once, then updates only `latest`. Pure CLI parsing and telemetry generation export from same script for Node tests.

**Tech Stack:** TypeScript, tsx, dotenv, Firebase Web SDK RTDB.

## Global Constraints

- Write only `projects/power-monitoring/devices/{deviceId}` RTDB nodes.
- Default interval 10 seconds; process stop means writes stop, so UI reaches Offline after 60 seconds.
- `--dry-run` never writes; `--remove` removes one named simulator node.
- Do not import scripts into app or features.

### Task 1: CLI Pure Behavior

**Files:**
- Create: `scripts/simulate-power-device.test.ts`
- Create: `scripts/simulate-power-device.ts`

- [ ] Write failing tests for defaults, flag parsing, invalid intervals, and monotonically increasing energy.
- [ ] Run `pnpm exec tsx --test scripts/simulate-power-device.test.ts`; expect module-not-found.
- [ ] Implement `parseSimulatorOptions` and `buildTelemetry`.
- [ ] Re-run test; expect pass.

### Task 2: RTDB Runner

**Files:**
- Modify: `scripts/simulate-power-device.ts`
- Modify: `package.json`

- [ ] Load `.env` and `.env.local` with dotenv, initialize Firebase RTDB, and write `reported` then `latest` via `set`/`update`.
- [ ] Add `simulate:power` package script.
- [ ] Verify `pnpm simulate:power --dry-run --once`; no RTDB write.
- [ ] Run `pnpm lint`, `npx tsc --noEmit`, and script test.
