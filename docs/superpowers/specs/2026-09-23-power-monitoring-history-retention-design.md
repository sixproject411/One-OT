# Power Monitoring History Retention Design

## Goal

Keep Power Monitor readings useful at two time scales: temporary 15-minute history for current-day inspection, and one permanent raw snapshot per factory day for long-term reporting.

## Requirements

- Keep existing Power Monitor 15-minute history path and reading fields.
- Remove 15-minute history from the previous factory day at midnight Asia/Jakarta.
- Store one raw Power Monitor snapshot per factory day permanently.
- Target daily capture at 06:00 Asia/Jakarta.
- If the device starts after 06:00 and no daily record exists, capture the first valid reading after startup.
- Do not average, aggregate, or transform the daily reading in firmware before storage.
- Preserve live RTDB data, OTA behavior, PM reading behavior, and reset/crash history.
- Prevent duplicate daily records with deterministic factory-date document IDs.
- Keep device deletion free of orphaned daily-history documents.

## Architecture

### Temporary 15-minute history

Keep documents at:

```text
projects/power-monitoring/devices/{deviceId}/history/{intervalKey}
```

Add `factoryDate` using `YYYY-MM-DD` in Asia/Jakarta. Keep stored reading timestamp in UTC. A Firebase Functions v2 scheduled function runs at `00:00` with `timeZone: "Asia/Jakarta"` and deletes only 15-minute documents where `factoryDate` is before the current factory date. The function uses Firebase Admin SDK and bounded server-side deletion. It never deletes daily history, diagnostics, device configuration, RTDB data, or latest readings.

Firestore TTL is intentionally not used: TTL deletion is asynchronous and may take up to 24 hours, which does not satisfy daily rollover behavior.

### Permanent daily history

Store documents at:

```text
projects/power-monitoring/devices/{deviceId}/dailyHistory/{YYYYMMDD}
```

Each document contains the raw PM snapshot fields already used by 15-minute history, plus UTC `timestamp` and local `factoryDate`. Firmware uses local Asia/Jakarta time only for the date key and 06:00 gate. It keeps UTC timestamps for storage consistency.

Firmware attempts one daily write after 06:00 when a valid reading exists and the deterministic daily document has not been created. A successful create marks the daily slot complete. Firestore conflict response `409` means another attempt already created the document and also marks the slot complete. A late startup therefore writes the current raw reading without creating duplicates.

Daily upload has independent pending, in-flight, retry, and backoff state. It must not block PM reading, OTA, diagnostics, latest writes, or the existing 15-minute history flow.

### Web reporting

Add typed daily-history data access and a read-only Daily History view on the Power Monitor device detail. Use the retained daily collection for monthly reporting and month energy calculations because temporary 15-minute documents no longer cover prior days. Keep current-day detail on 15-minute history. Reuse existing reading normalization and chart/table patterns where compatible.

Extend admin device deletion to remove both `history` and `dailyHistory` subcollections before deleting device configuration.

## Error handling

- Scheduled cleanup is idempotent. Re-running after partial deletion is safe.
- Scheduled function throws on failed deletion so platform retry can occur.
- Firmware retries failed daily writes with existing Firebase session lifecycle and bounded backoff.
- Firmware keeps deterministic IDs across reconnects and reboots.
- Missing or malformed daily documents are ignored by web normalization rather than crashing UI.
- Existing reset/crash event persistence remains unchanged.

## Deployment and security

- Add a `functions/` TypeScript package with `firebase-functions` v2 and `firebase-admin`.
- Add Firebase Functions configuration to `firebase.json` and package scripts/workspace configuration as required by the repository.
- Scheduled Functions require Cloud Scheduler and Blaze billing.
- Do not deploy Functions or Firebase rules without explicit user approval.
- Existing non-APAR Firestore rules remain a development-only concern and are not broadened by this feature.

## Verification

- Add focused host tests for factory-date calculation, 06:00 gate, late-start fallback, deterministic daily IDs, and raw field preservation.
- Add focused tests for cleanup date selection and protection of daily/diagnostic collections where the Functions runtime supports it.
- Run affected lint and TypeScript checks.
- Run firmware host diagnostics tests where applicable.
- At integration boundary run web typecheck, lint, and build.
- Compile/upload firmware with Arduino IDE using the project's required ESP32 core after code verification.
