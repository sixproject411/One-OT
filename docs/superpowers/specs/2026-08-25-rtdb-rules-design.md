# RTDB Rules Hardening Design

## Goal

Replace open Realtime Database rules with version-controlled, authenticated access rules without changing authenticated web or firmware behavior.

## Scope

- Add `firebase/database.rules.json` with root deny-by-default access.
- Allow read/write only to known `ot-upa-insight` RTDB trees when Firebase Auth token exists.
- Add root `firebase.json` mapping Firebase rules in `firebase/`.
- Do not change web code, firmware code, Firebase Auth users, RTDB paths, payload shapes, or control flows.
- Do not deploy rules. Deployment stays an explicit operator action.

## Excluded

- Firestore least-privilege rules. `firebase/firestore.rules` is a deny-default placeholder and must not deploy until Firestore collection rules are designed and tested.
- Custom claims, firmware service accounts, device identity migration, and per-role RTDB authorization.
- Payload `.validate` rules. Current firmware includes active and legacy payload variants; unverified validation could reject valid telemetry or commands.
- Separate rules for `ot-biscuitcounter` and `ot-energymonitoring`; they are different Firebase projects.

## Inventory

This ruleset covers the `ot-upa-insight` RTDB instance only.

| Path | Web behavior | Firmware behavior |
| --- | --- | --- |
| `projects/UPATrayWatcher/gateways/$gatewayId` | Reads gateway/device state; writes `info`, `control`, `commands`; removes gateway/device | V5 bridge writes `status`, device `status`, control/command ACKs; polls `control` and `commands` |
| `projects/UPATrayWatcher/devices/$deviceId` | Legacy web compatibility | V0/V4 legacy telemetry/control paths |
| `projects/UPATrayWatcher/bridge/commands` | Legacy web compatibility | V4 bridge command polling/ACK |
| `projects/UPACoolerMonitor/devices/$deviceId` | Reads state; writes control | V4 bridge writes status/info/control ACK and polls control |
| `projects/UPAEnergyMonitoring/devices/$deviceId` | Reads state; development settings writes status/device | Current web path; active firmware is separate Firebase project |
| `projects/UPAMixerAutomation/devices/$deviceId` | Reads status; writes command | Firmware contract consumes command/writes status |

## Rules Design

Root `.read` and `.write` are `false`. Each inventory path has `.read` and `.write` set to `auth != null`.

This preserves existing behavior for authenticated users and all current firmware because they authenticate with Firebase `UserAuth`. It rejects anonymous REST calls and browser clients without Firebase Auth, closing critical public read/write exposure.

Rules do not grant access at `projects` parent level. RTDB read/write rules cascade, so parent authorization would unintentionally expose future or unrelated device trees.

## Configuration

Root `firebase.json` owns deployment mapping:

```json
{
  "database": {
    "rules": "firebase/database.rules.json"
  },
  "storage": {
    "rules": "firebase/storage.rules"
  }
}
```

Firestore mapping references a deny-default placeholder. It exists to complete Firebase configuration structure, not for deployment.

## Verification

Before production deployment:

1. Parse `firebase/database.rules.json` and `firebase.json` with Node JSON parsing.
2. Run `pnpm lint`, `npx tsc --noEmit`, and `pnpm build`; app runtime imports remain unchanged.
3. In Firebase Emulator Suite or Rules Playground, verify anonymous read/write to each listed path is denied and authenticated read/write is allowed.
4. After operator deploy, log into web app and exercise tray control, cooler pulse/settings, mixer command, and dashboard subscriptions. Confirm each bridge receives and ACKs commands.

## Rollback

Re-deploy previous known-good rules only if verified authenticated flows fail. Never restore public `true` rules. Temporary fallback is `auth != null` at root while path issue is investigated.
