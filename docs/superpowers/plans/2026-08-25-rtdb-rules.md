# RTDB Rules Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Version and apply authenticated-only RTDB access rules without changing authorized web or firmware operations.

**Architecture:** `firebase/database.rules.json` denies root access, then grants authenticated read/write only for inventoried `ot-upa-insight` paths. Root `firebase.json` maps Firebase rules for explicit deployment. No application or firmware file changes.

**Tech Stack:** Firebase Realtime Database Security Rules, Firebase CLI configuration, Node.js JSON parser.

## Global Constraints

- Do not change web code, firmware code, Firebase Auth users, RTDB paths, payload shapes, or control flows.
- Do not deploy rules. Deployment remains explicit operator action.
- Do not add custom claims, service accounts, role checks, or payload `.validate` rules.
- Deny root access; grant only known active and legacy `ot-upa-insight` RTDB trees to `auth != null`.
- Keep separate `ot-biscuitcounter` and `ot-energymonitoring` Firebase projects out of scope.
- No Firebase Rules emulator harness exists; verify JSON syntax plus existing lint, TypeScript, and production build checks.

---

### Task 1: Add Compatibility-First RTDB Rules

**Files:**
- Create: `firebase/database.rules.json`

**Interfaces:**
- Produces: Firebase RTDB JSON rules for the `ot-upa-insight` database.

- [ ] **Step 1: Write parse check before rules exist**

Run:

```bash
node -e "JSON.parse(require('node:fs').readFileSync('firebase/database.rules.json', 'utf8'))"
```

Expected: non-zero exit because `firebase/database.rules.json` does not exist.

- [ ] **Step 2: Add deny-by-default rules**

Create `firebase/database.rules.json` with exact path grants:

```json
{
  "rules": {
    ".read": false,
    ".write": false,
    "projects": {
      "UPATrayWatcher": {
        "gateways": {
          "$gatewayId": {
            ".read": "auth != null",
            ".write": "auth != null"
          }
        },
        "devices": {
          "$deviceId": {
            ".read": "auth != null",
            ".write": "auth != null"
          }
        },
        "bridge": {
          "commands": {
            ".read": "auth != null",
            ".write": "auth != null"
          }
        }
      },
      "UPACoolerMonitor": {
        "devices": {
          "$deviceId": {
            ".read": "auth != null",
            ".write": "auth != null"
          }
        }
      },
      "UPAEnergyMonitoring": {
        "devices": {
          "$deviceId": {
            ".read": "auth != null",
            ".write": "auth != null"
          }
        }
      },
      "UPAMixerAutomation": {
        "devices": {
          "$deviceId": {
            ".read": "auth != null",
            ".write": "auth != null"
          }
        }
      }
    }
  }
}
```

- [ ] **Step 3: Verify JSON and deny-default shape**

Run:

```bash
node -e "const r=JSON.parse(require('node:fs').readFileSync('firebase/database.rules.json','utf8')).rules; if (r['.read'] !== false || r['.write'] !== false || r.projects.UPATrayWatcher.gateways['$gatewayId']['.read'] !== 'auth != null') process.exit(1)"
```

Expected: exit code 0.

### Task 2: Configure Firebase CLI Rule Mapping

**Files:**
- Create: `firebase.json`

**Interfaces:**
- Consumes: `firebase/database.rules.json`, `firebase/storage.rules`.
- Produces: Firebase CLI mapping usable by `firebase deploy --only database,storage`.

- [ ] **Step 1: Write parse check before config exists**

Run:

```bash
node -e "JSON.parse(require('node:fs').readFileSync('firebase.json', 'utf8'))"
```

Expected: non-zero exit because `firebase.json` does not exist.

- [ ] **Step 2: Add RTDB and Storage rule mappings**

Create `firebase.json`:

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

- [ ] **Step 3: Verify JSON and mapping values**

Run:

```bash
node -e "const c=JSON.parse(require('node:fs').readFileSync('firebase.json','utf8')); if (c.database?.rules !== 'firebase/database.rules.json' || c.storage?.rules !== 'firebase/storage.rules') process.exit(1)"
```

Expected: exit code 0.

### Task 3: Verify Application Compatibility

**Files:**
- No source changes.

- [ ] **Step 1: Run static checks**

Run:

```bash
pnpm lint
npx tsc --noEmit
pnpm build
```

Expected: each command exits 0.

- [ ] **Step 2: Record post-deploy acceptance checks**

Do not deploy. Before operator deploy, use Firebase Rules Playground or Emulator to verify unauthenticated operations fail and authenticated operations succeed on each allowed path. After deploy, exercise tray control, cooler pulse/settings, mixer command, and all dashboard status subscriptions.
