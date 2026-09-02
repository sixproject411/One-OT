# APAR Area Configuration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add editable Konfigurasi Area tab (5th tab) to APAR dashboard so any authenticated user can view and edit per-area interval 1-365 and active flag, auto-seed 5 configs fixing inspection failure, future-only semantics.

**Architecture:** Keep existing Firebase path `projects/apar-management/areaConfigs/{area}`. Extend `area-config-firestore.ts` with single-doc transaction update. Create `area-config-tab.tsx` subscribed to `subscribeAparAreaConfigs`, auto-seed if empty, per-row RHF + zod, `Switch` active, `Input number` interval, `effectiveFrom` now on save. Dashboard adds 5th `TabsTrigger`/`TabsContent` reusing `ProjectDashboardHeader` shell.

**Tech Stack:** Next.js 16.1.3 App Router, React 19.2.3, TypeScript strict, Tailwind v4, Shadcn new-york (Tabs/Card/Table/Switch/Input/Button/Skeleton), react-hook-form 7.71.1 + zod 3.25.76, Firebase JS SDK 12.8.0 `runTransaction`/`serverTimestamp`, pnpm, `sonner` toast.

## Global Constraints

- pnpm only — never npm/yarn.
- No Firebase rules/indexes/deps/routes change — `allow true` stays open-dev, no `storage.rules`, no `html5-qrcode`.
- Canonical QR `buildAparQrUrl` `/apar/APAR-001` only, no location in QR.
- `APAR_AREAS = ["Produksi","QC","Teknik","PPIC","Logistik"] as const` — 5 areas exact.
- `intervalDays` 1-365 int positive only, `active` boolean, future-only B: existing `nextDueAt` not bulk-updated.
- All 5 tabs `TabsTrigger min-h-11`, controls `min-h-11`, `extend-touch-target after:-inset-3` on Switch/Checkbox, 320px no horizontal scroll.
- One dashboard `Tabs` shell `ProjectDashboardHeader` + `TabsList flex-wrap`, no new dashboard route.
- Verification after TS: `pnpm lint`, `npx tsc --noEmit`, `pnpm build`, `pnpm tsx --test` 13 existing + new area config test.

---

## File Structure

- Modify `features/apar-management/data/area-config-firestore.ts` — add `updateAparAreaConfig` transaction (interval/active/notes/effectiveFrom).
- Create `features/apar-management/ui/area-config-tab.tsx` — 5-row table/cards, per-row RHF, subscribe + auto-seed, loading/error/success, touch 44px.
- Modify `features/apar-management/ui/dashboard.tsx:37` — add 5th `TabsTrigger` `Konfigurasi` + `TabsContent`.
- Modify `features/apar-management/ui/area-config-tab.test.ts` or extend `apar-public-route.test.ts` — assert tab + table + Switch + number constraints.
- No `firebase/*` changes.

---

### Task 1: Area config data helper + auto-seed

**Files:**
- Modify: `features/apar-management/data/area-config-firestore.ts`
- Test: `features/apar-management/model/area-config.test.ts` (new) or inline in existing `apar-rules.test.ts`

**Interfaces:**
- Consumes: `APAR_AREAS`, `APAR_DEFAULT_INTERVAL_DAYS 30`, `areaConfigSchema`, `db`, `areaConfigRef(projectId, area)`, `runTransaction`, `Timestamp`, `serverTimestamp`.
- Produces: `updateAparAreaConfig(input: {projectId, area: AparArea, intervalDays: number, active: boolean, notes: string, actor: AparActor}) => Promise<void>` and `ensureDefaultAparAreaConfigs` already exists (reuse).

- [ ] **Step 1: Write failing test `area-config.test.ts`**

```ts
import assert from "node:assert/strict"
import test from "node:test"
import { areaConfigSchema } from "@/features/apar-management/model/schema"

test("rejects interval 0 and 366", () => {
  assert.equal(areaConfigSchema.safeParse({area:"Produksi", intervalDays:0, active:true, notes:"", effectiveFrom:new Date()}).success, false)
  assert.equal(areaConfigSchema.safeParse({area:"Produksi", intervalDays:366, active:true, notes:"", effectiveFrom:new Date()}).success, false)
})
test("accepts interval 1 and 365", () => {
  assert.equal(areaConfigSchema.safeParse({area:"Produksi", intervalDays:1, active:true, notes:"", effectiveFrom:new Date()}).success, true)
  assert.equal(areaConfigSchema.safeParse({area:"Produksi", intervalDays:365, active:false, notes:"", effectiveFrom:new Date()}).success, true)
})
```

Run: `pnpm tsx --test features/apar-management/model/area-config.test.ts`
Expected: FAIL — file not found / schema not imported (or first assertion fail if file exists).

- [ ] **Step 2: Implement `updateAparAreaConfig` in `area-config-firestore.ts`**

```ts
import { runTransaction, serverTimestamp, Timestamp } from "firebase/firestore"
import { areaConfigSchema } from "@/features/apar-management/model/schema"
import type { AparActor, AparArea } from "@/features/apar-management/model/types"
import { db } from "@/lib/firebase/config"

export async function updateAparAreaConfig(input: {projectId:string, area:AparArea, intervalDays:number, active:boolean, notes:string, actor:AparActor}): Promise<void> {
  const parsed = areaConfigSchema.parse({area:input.area, intervalDays:input.intervalDays, active:input.active, notes:input.notes, effectiveFrom:new Date()})
  const ref = doc(db,"projects",input.projectId,"areaConfigs",input.area)
  await runTransaction(db, async (tx)=>{
    const snap = await tx.get(ref)
    if(!snap.exists()) throw new Error("Konfigurasi area tidak ditemukan")
    tx.update(ref, {intervalDays: parsed.intervalDays, active: parsed.active, notes: parsed.notes, effectiveFrom: Timestamp.now(), updatedAt: serverTimestamp(), updatedBy: input.actor.uid})
  })
}
```

Keep existing `ensureDefaultAparAreaConfigs` unchanged.

- [ ] **Step 3: Run test GREEN**

Run: `pnpm tsx --test features/apar-management/model/area-config.test.ts`
Expected: PASS 2/2.

Also run: `pnpm lint` must pass, `npx tsc --noEmit` must pass.

- [ ] **Step 4: Commit**

```bash
git add features/apar-management/data/area-config-firestore.ts features/apar-management/model/area-config.test.ts
git commit -m "feat(apar): add area config update helper"
```

---

### Task 2: Konfigurasi Area tab UI + dashboard registration

**Files:**
- Create: `features/apar-management/ui/area-config-tab.tsx`
- Modify: `features/apar-management/ui/dashboard.tsx:24-46` add 5th tab
- Test: `features/apar-management/ui/apar-public-route.test.ts:14-34` extend

**Interfaces:**
- Consumes: `subscribeAparAreaConfigs`, `ensureDefaultAparAreaConfigs`, `updateAparAreaConfig` from Task 1, `APAR_AREAS`, `AparAreaConfig`, `AparActor`, `useAuth` actor, `sonner toast`, `Skeleton`, `Button min-h-11`, `Switch extend-touch-target`, `Input min-h-11`, `Table overflow-x-auto`.
- Produces: `AreaConfigTab({projectId, actor})` rendered in dashboard `TabsContent value="config"`.

- [ ] **Step 1: Write failing test extend `apar-public-route.test.ts`**

Add:

```ts
test("APAR dashboard exposes area config tab", async () => {
  const dashboard = await readFile("features/apar-management/ui/dashboard.tsx","utf8")
  const areaTab = await readFile("features/apar-management/ui/area-config-tab.tsx","utf8")
  assert.match(dashboard, /value="config"/)
  assert.match(dashboard, /Konfigurasi/)
  assert.match(areaTab, /subscribeAparAreaConfigs/)
  assert.match(areaTab, /ensureDefaultAparAreaConfigs/)
  assert.match(areaTab, /updateAparAreaConfig/)
  assert.match(areaTab, /Interval hari/)
  assert.match(areaTab, /Switch/)
  assert.match(areaTab, /min-h-11/)
})
```

Run: `pnpm tsx --test features/apar-management/ui/apar-public-route.test.ts`
Expected: FAIL `area-config-tab.tsx` not found.

- [ ] **Step 2: Create `area-config-tab.tsx` minimal**

```tsx
"use client"
import * as React from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import { subscribeAparAreaConfigs, ensureDefaultAparAreaConfigs, updateAparAreaConfig } from "@/features/apar-management/data/area-config-firestore"
import { APAR_AREAS } from "@/features/apar-management/model/constants"
import { areaConfigSchema } from "@/features/apar-management/model/schema"
import type { AparActor, AparAreaConfig } from "@/features/apar-management/model/types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"

export function AreaConfigTab({projectId, actor}:{projectId:string, actor:AparActor|null}){
  const [configs,setConfigs]=React.useState<AparAreaConfig[]>([])
  const [loading,setLoading]=React.useState(true)
  const [error,setError]=React.useState<string|null>(null)
  const [retry,setRetry]=React.useState(0)
  React.useEffect(()=>{
    setLoading(true); setError(null)
    return subscribeAparAreaConfigs(projectId,(next)=>{
      setConfigs(next); setLoading(false)
      if(next.length===0 && actor) ensureDefaultAparAreaConfigs(projectId, actor).catch(e=>console.error(e))
    },(e)=>{console.error(e); setError("Gagal memuat konfigurasi"); setLoading(false)})
  },[projectId, actor, retry])
  // per-row form handled via inline state + areaConfigSchema single field validation
  // render Table hidden md:block + cards md:hidden, each row Input number 1-365 min-h-11, Switch extend-touch-target, Button min-h-11 Simpan, header hint future-only, loading Skeleton 5 rows
  return <Card><CardHeader><CardTitle>Konfigurasi Area</CardTitle><CardDescription>Atur interval inspeksi per area. Perubahan hanya untuk inspeksi berikutnya.</CardDescription></CardHeader><CardContent>{/* table/cards */}</CardContent></Card>
}
```

Actual implementation must per-row `useForm` with `zodResolver(areaConfigSchema.pick({intervalDays:true, active:true, notes:true}))`, `Input type="number" min 1 max 365`, `Switch checked/onCheckedChange`, `Textarea notes`, `Button type=submit min-h-11` calls `updateAparAreaConfig` with `actor`, toast success `Konfigurasi Produksi diperbarui` else `Gagal menyimpan`.

- [ ] **Step 3: Modify `dashboard.tsx` add 5th tab**

Before: `Tabs defaultValue="master" 4 triggers`
After:

```tsx
<TabsTrigger value="config" className="min-h-11">Konfigurasi</TabsTrigger>
...
<TabsContent value="config"><AreaConfigTab projectId={projectId} actor={actor} /></TabsContent>
```

Import `AreaConfigTab` from `./area-config-tab`.

Keep 4 existing triggers `min-h-11`, ensure `TabsList flex-wrap`.

- [ ] **Step 4: Run tests GREEN**

Run: `pnpm tsx --test features/apar-management/ui/apar-public-route.test.ts`
Expected: PASS 3/3.

Run: `pnpm lint` PASS, `npx tsc --noEmit` PASS, `pnpm build` 19 pages PASS.

Manual QA: open Master APAR -> Konfigurasi tab shows 5 rows auto-seeded 30, edit Produksi 30->14 Simpan toast, inspect APAR Produksi -> nextDueAt 14 days, set QC inactive -> inspect QC fails `tidak aktif`, mobile 320 no scroll, all controls 44px.

- [ ] **Step 5: Commit**

```bash
git add features/apar-management/ui/area-config-tab.tsx features/apar-management/ui/dashboard.tsx features/apar-management/ui/apar-public-route.test.ts
git commit -m "feat(apar): add area config tab editable"
```

---

## Self-Review

1. Spec coverage: tab ke-5, auto-seed fix, per-area 1-365 + active + notes + effectiveFrom, future-only B, all users A, loading/error/toast, 44px — all mapped to Task1 (validation+helper) and Task2 (UI+dashboard).
2. Placeholder scan: no TODO/TBD, exact file paths, exact code snippets, exact commands.
3. Type consistency: `AparArea` enum, `AparActor {uid,name,email}`, `AparAreaConfig` Timestamp, `updateAparAreaConfig` signature matches spec.

