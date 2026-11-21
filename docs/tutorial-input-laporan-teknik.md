> **Catatan kondisi saat ini:** tutorial ini adalah panduan pembangunan awal. Implementasi aktif sudah berkembang: form baru ada di `ui/capture-entry-page.tsx` (LKM, PM, gas, listrik, air), `ui/kpi-cards.tsx` sudah dihapus, dan `ui/report-form-dialog.tsx` hanya berupa legacy yang tidak dipakai dashboard. Bagian yang menyebut keduanya merupakan referensi historis, bukan daftar file aktif.

# Daftar Isi

1. Pendahuluan
2. Analisis Kebutuhan
3. Arsitektur dan Alur Fitur
4. Desain Data
5. Implementasi Langkah demi Langkah
6. Firestore Rules dan Indexes
7. Testing dan QA
8. Deploy
9. Troubleshooting
10. Lampiran

---

# 1. Pendahuluan

## 1.1 Tujuan tutorial

Tutorial ini memandu kamu membangun fitur **Input Laporan Teknik** di aplikasi One-OT: sebuah modul untuk mencatat, melacak, dan melaporkan kerusakan mesin produksi. Fitur ini mencakup form pelaporan, daftar laporan, filter dan pencarian, KPI ringkas, master mesin, serta riwayat perubahan status.

Tutorial ditulis untuk kondisi repo saat ini. Di dalam repo sudah ada skeleton `features/input-laporan-teknik/` dengan 4 file dan koleksi root `laporan-teknik` yang belum memiliki Firestore rule. Kamu akan **meng-upgrade skeleton tersebut** menjadi fitur yang siap dipakai, bukan membuat folder duplikat.

## 1.2 Ruang lingkup MVP

| Termasuk MVP | Di luar MVP (bisa ditambahkan nanti) |
|---|---|
| CRUD laporan kerusakan | Upload foto kerusakan |
| Master mesin sederhana | Komentar dan mention |
| Status dan riwayat status | Notifikasi email/WhatsApp |
| Filter status, prioritas, line | Role teknisi terpisah |
| Pencarian nomor/mesin/deskripsi | Approval berlapis |
| KPI: open, critical, resolved, downtime | Integrasi spare part dan purchasing |
| Nomor laporan otomatis | SLA timer dan eskalasi |

## 1.3 Prasyarat

- Node.js 20 atau lebih baru dan `pnpm` sudah terpasang.
- Akses ke repo `sixproject411/One-OT`.
- Firebase project `six-project-ot-integrate-8b707` dan akses ke Firebase Console.
- Sudah membaca `AGENTS.md` di root, `app/AGENTS.md`, dan `features/AGENTS.md`.
- Sudah login Firebase CLI:

```bash
firebase login
firebase use six-project-ot-integrate-8b707
```

- File `.env.local` berisi variabel `NEXT_PUBLIC_FIREBASE_*` yang valid.

## 1.4 Konvensi kode repo

- Nama file `kebab-case`, hook diawali `use-`.
- Tidak memakai TypeScript `enum`; gunakan `as const` union.
- Import memakai alias `@/`.
- Import tipe memakai `import type`.
- Komponen client wajib `"use client"` bila memakai hook atau browser API.
- Umpan balik user memakai `toast` dari `sonner`; error developer memakai `console.error`.
- Package manager hanya `pnpm`.

---

# 2. Analisis Kebutuhan

## 2.1 Latar belakang

Kerusakan mesin saat ini dicatat lewat chat, kertas, atau spreadsheet terpisah. Akibatnya riwayat kerusakan sulit ditelusuri, downtime tidak terukur, dan tindakan perbaikan tidak terdokumentasi. Fitur Input Laporan Teknik menyatukan proses tersebut di portal One-OT.

## 2.2 User stories

| ID | User story | Acceptance criteria |
|---|---|---|
| US-01 | Sebagai user, saya bisa membuat laporan kerusakan mesin | Form menyimpan laporan dengan status awal `reported` dan nomor laporan otomatis |
| US-02 | Sebagai user, saya bisa melihat daftar laporan terbaru | Daftar terurut dari laporan terbaru dan bisa difilter |
| US-03 | Sebagai user, saya bisa mencari laporan | Pencarian mencakup nomor, nama mesin, dan deskripsi |
| US-04 | Sebagai user, saya bisa mengubah status laporan | Hanya transisi status yang valid yang ditampilkan |
| US-05 | Sebagai user, saya bisa melihat detail dan riwayat | Detail menampilkan seluruh field dan timeline log |
| US-06 | Sebagai user, saya bisa mengelola master mesin | Mesin bisa ditambah, diubah, dan dihapus |
| US-07 | Sebagai admin, saya bisa menghapus laporan | Tombol hapus hanya muncul untuk admin |
| US-08 | Sebagai user, saya melihat ringkasan kondisi | KPI open, critical, resolved bulan ini, dan total downtime tampil |

## 2.3 Di luar ruang lingkup

- Foto dan lampiran belum diimplementasikan.
- Role teknisi belum dipisahkan; semua user login boleh mengubah status.
- Penghapusan laporan dibatasi admin sebagai pengaman.

## 2.4 Definisi status

| Status | Label | Arti |
|---|---|---|
| `reported` | Dilaporkan | Laporan baru masuk |
| `in_progress` | Dikerjakan | Teknisi sedang menangani |
| `waiting_part` | Menunggu Spare Part | Perbaikan tertahan menunggu part |
| `resolved` | Selesai Diperbaiki | Perbaikan selesai, menunggu verifikasi |
| `closed` | Ditutup | Laporan selesai dan diverifikasi |
| `cancelled` | Dibatalkan | Laporan tidak valid atau duplikat |

## 2.5 Definisi prioritas

| Prioritas | Label | Kapan dipakai |
|---|---|---|
| `low` | Rendah | Tidak menghentikan produksi |
| `medium` | Sedang | Mengganggu sebagian proses |
| `high` | Tinggi | Menghentikan satu line |
| `critical` | Kritis | Menghentikan produksi atau berisiko keselamatan |

---

# 3. Arsitektur dan Alur Fitur

## 3.1 Posisi fitur di aplikasi

Fitur mengikuti pola dispatcher proyek yang sudah ada:

```text
app/(dashboard)/projects/[id]/page.tsx
        │
        ├── project.id === "input-laporan-teknik"
        │       └── InputLaporanTeknikDashboard
        │               └── features/input-laporan-teknik/index.ts
        │                       └── ui/dashboard.tsx
        │
        ├── components/dashboard/index.ts  (barrel export)
        └── lib/firebase/seed-projects.ts  (metadata project)
```

## 3.2 Pembagian layer

| Layer | File | Tanggung jawab |
|---|---|---|
| Model | `model/types.ts` | Tipe domain dan konstanta status |
| Model | `model/constants.ts` | Label dan aturan transisi status |
| Model | `model/schema.ts` | Validasi form dengan Zod |
| Data | `data/reports-firestore.ts` | Subscribe, create, update status, log |
| Data | `data/machines-firestore.ts` | CRUD master mesin |
| Hook | `hooks/use-laporan-teknik.ts` | Menggabungkan subscription dan loading state |
| UI | `ui/dashboard.tsx` | Shell fitur, tab, KPI, dialog |
| UI | `ui/dashboard.tsx` | Ringkasan angka dan tab (menggantikan `kpi-cards.tsx`) |
| UI | `ui/report-table.tsx` | Tabel, filter, pencarian |
| UI | `ui/capture-entry-page.tsx` | Form baru LKM/PM/gas/listrik/air (menggantikan `report-form-dialog.tsx`) |
| UI | `ui/report-detail-sheet.tsx` | Detail dan aksi status |
| UI | `ui/machine-master-tab.tsx` | Master mesin |

## 3.3 Alur status

```text
                 ┌──────────────┐
                 │   reported   │
                 └──────┬───────┘
                        │ mulai dikerjakan
                        ▼
                 ┌──────────────┐
        ┌───────▶│  in_progress │◀───────┐
        │        └──────┬───────┘        │
        │               │ menunggu part  │ part datang
        │               ▼                │
        │        ┌──────────────┐        │
        └────────│ waiting_part │────────┘
                 └──────┬───────┘
                        │ selesai
                        ▼
                 ┌──────────────┐
                 │   resolved   │
                 └──────┬───────┘
                        │ verifikasi
                        ▼
                 ┌──────────────┐
                 │    closed    │
                 └──────────────┘

Dari reported, in_progress, dan waiting_part, laporan bisa dibatalkan
menjadi cancelled.
```

## 3.4 Aturan transisi

| Dari | Boleh pindah ke |
|---|---|
| `reported` | `in_progress`, `cancelled` |
| `in_progress` | `waiting_part`, `resolved`, `cancelled` |
| `waiting_part` | `in_progress`, `resolved`, `cancelled` |
| `resolved` | `closed`, `in_progress` |
| `closed` | tidak ada |
| `cancelled` | tidak ada |

Aturan ini diletakkan di `model/constants.ts` agar UI dan test memakai sumber yang sama.

## 3.5 Alur data

1. User membuka proyek `Input Laporan Teknik`.
2. Dashboard berlangganan `reports` dan `machines` lewat `onSnapshot`.
3. User mengisi form; Zod memvalidasi; data ditulis ke Firestore.
4. Setiap perubahan status menulis satu dokumen ke subkoleksi `logs`.
5. `onSnapshot` memperbarui tabel, KPI, dan timeline tanpa refresh.
6. Admin dapat menghapus laporan; user biasa tidak melihat tombol hapus.

---

# 4. Desain Data

## 4.1 Struktur Firestore

```text
projects/
└── input-laporan-teknik/
    ├── reports/{reportId}
    │   └── logs/{logId}
    └── machines/{machineId}
```

Path memakai project ID literal `input-laporan-teknik`, sama seperti pola APAR. Ini memudahkan rules yang ketat dan mencegah fitur ini ikut terbuka oleh catch-all `projects/{projectId}/{document=**}`.

## 4.2 Field `reports`

| Field | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `nomorLaporan` | string | ya | Contoh `LT-202611-A1B2C3` |
| `tanggalKejadian` | Timestamp | ya | Tanggal dan jam kerusakan |
| `line` | string | ya | Line produksi |
| `area` | string | tidak | Area atau lokasi mesin |
| `machineId` | string | ya | ID dokumen di `machines` |
| `machineName` | string | ya | Snapshot nama mesin saat laporan dibuat |
| `kategori` | string | ya | `mekanik`, `elektrik`, `pneumatik`, `hidrolik`, `software`, `lainnya` |
| `prioritas` | string | ya | `low`, `medium`, `high`, `critical` |
| `deskripsi` | string | ya | Minimal 10 karakter |
| `tindakanSementara` | string | tidak | Tindakan yang sudah dilakukan |
| `pelaporNama` | string | ya | Nama pelapor |
| `teknisiNama` | string | tidak | Nama teknisi yang menangani |
| `status` | string | ya | Status awal `reported` |
| `downtimeMenit` | number | ya | Total downtime dalam menit |
| `createdAt` | Timestamp | ya | Diisi `serverTimestamp()` |
| `updatedAt` | Timestamp | ya | Diisi `serverTimestamp()` |
| `createdBy` | string | ya | UID pembuat |
| `updatedBy` | string | ya | UID pengubah terakhir |

`machineName` sengaja disalin ke laporan agar riwayat tetap terbaca meskipun nama mesin di master berubah.

## 4.3 Field `logs`

| Field | Tipe | Keterangan |
|---|---|---|
| `fromStatus` | string atau null | Null saat laporan dibuat |
| `toStatus` | string | Status baru |
| `note` | string | Catatan perubahan |
| `byUid` | string | UID pengubah |
| `byName` | string | Nama pengubah |
| `createdAt` | Timestamp | Waktu perubahan |

## 4.4 Field `machines`

| Field | Tipe | Keterangan |
|---|---|---|
| `code` | string | Kode unik mesin, misalnya `COOLER-01` |
| `name` | string | Nama mesin |
| `line` | string | Line produksi |
| `area` | string | Area mesin |
| `active` | boolean | Mesin aktif atau tidak |

## 4.5 Nomor laporan

Nomor laporan dibuat dari tanggal dan potongan document ID agar tidak memerlukan counter transaction:

```ts
function buildNomorLaporan(date: Date, documentId: string) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const suffix = documentId.slice(-6).toUpperCase()
  return `LT-${year}${month}-${suffix}`
}
```

Contoh hasil: `LT-202611-A1B2C3`.

## 4.6 Indexes

Untuk MVP, dashboard mengambil 200 laporan terbaru dengan satu query:

```ts
query(reportsRef(), orderBy("createdAt", "desc"), limit(200))
```

Filter status, prioritas, line, dan pencarian dilakukan di client. Dengan demikian **belum ada composite index yang wajib**.

Jika nanti filter dipindahkan ke server, tambahkan composite index berikut ke `firebase/firestore.indexes.json`:

```json
{
  "collectionGroup": "reports",
  "queryScope": "COLLECTION",
  "fields": [
    { "fieldPath": "status", "order": "ASCENDING" },
    { "fieldPath": "createdAt", "order": "DESCENDING" }
  ]
}
```

Ulangi pola yang sama untuk `prioritas` dan `line`.

## 4.7 Rules dan jebakan catch-all

Firestore rules bersifat **OR aditif**. Menambahkan rule ketat untuk `projects/input-laporan-teknik/...` tidak akan menutup akses selama catch-all lama masih mengizinkan path tersebut:

```javascript
match /projects/{projectId}/{document=**} {
  allow read, write: if projectId != 'apar-management';
}
```

Karena itu, catch-all harus dikecualikan untuk project `input-laporan-teknik`:

```javascript
match /projects/{projectId}/{document=**} {
  allow read, write: if projectId != 'apar-management'
    && projectId != 'input-laporan-teknik';
}
```

Setelah itu, rule spesifik untuk fitur ini baru benar-benar berlaku.

---

# 5. Implementasi Langkah demi Langkah

## 5.0 File yang akan dibuat dan diubah

```text
features/input-laporan-teknik/
├── index.ts
├── model/
│   ├── types.ts
│   ├── constants.ts
│   └── schema.ts
├── data/
│   ├── reports-firestore.ts
│   └── machines-firestore.ts
├── hooks/
│   └── use-laporan-teknik.ts
└── ui/
    ├── dashboard.tsx
    ├── kpi-cards.tsx
    ├── report-table.tsx
    ├── report-form-dialog.tsx
    ├── report-detail-sheet.tsx
    └── machine-master-tab.tsx

lib/firebase/seed-projects.ts
firebase/firestore.rules
firebase/firestore.indexes.json (opsional, lihat Bab 6)
```

File lama `data/laporan-teknik-firestore.ts` dan isi `model/types.ts` akan diganti. Hapus file lama setelah migrasi agar tidak ada dua sumber data.

## 5.1 `model/types.ts`

```ts
import type { Timestamp } from "firebase/firestore"

export const LAPORAN_STATUSES = [
  "reported",
  "in_progress",
  "waiting_part",
  "resolved",
  "closed",
  "cancelled",
] as const

export type LaporanStatus = (typeof LAPORAN_STATUSES)[number]

export const LAPORAN_PRIORITIES = ["low", "medium", "high", "critical"] as const
export type LaporanPriority = (typeof LAPORAN_PRIORITIES)[number]

export const KERUSAKAN_CATEGORIES = [
  "mekanik",
  "elektrik",
  "pneumatik",
  "hidrolik",
  "software",
  "lainnya",
] as const
export type KerusakanCategory = (typeof KERUSAKAN_CATEGORIES)[number]

export interface LaporanTeknik {
  id: string
  nomorLaporan: string
  tanggalKejadian: Timestamp | null
  line: string
  area: string
  machineId: string
  machineName: string
  kategori: KerusakanCategory
  prioritas: LaporanPriority
  deskripsi: string
  tindakanSementara: string
  pelaporNama: string
  teknisiNama: string
  status: LaporanStatus
  downtimeMenit: number
  createdAt: Timestamp | null
  updatedAt: Timestamp | null
  createdBy: string
  updatedBy: string
}

export interface LaporanTeknikLog {
  id: string
  fromStatus: LaporanStatus | null
  toStatus: LaporanStatus
  note: string
  byUid: string
  byName: string
  createdAt: Timestamp | null
}

export interface Machine {
  id: string
  code: string
  name: string
  line: string
  area: string
  active: boolean
}
```

## 5.2 `model/constants.ts`

```ts
import type {
  KerusakanCategory,
  LaporanPriority,
  LaporanStatus,
} from "./types"

export const STATUS_LABELS: Record<LaporanStatus, string> = {
  reported: "Dilaporkan",
  in_progress: "Dikerjakan",
  waiting_part: "Menunggu Spare Part",
  resolved: "Selesai Diperbaiki",
  closed: "Ditutup",
  cancelled: "Dibatalkan",
}

export const PRIORITY_LABELS: Record<LaporanPriority, string> = {
  low: "Rendah",
  medium: "Sedang",
  high: "Tinggi",
  critical: "Kritis",
}

export const CATEGORY_LABELS: Record<KerusakanCategory, string> = {
  mekanik: "Mekanik",
  elektrik: "Elektrik",
  pneumatik: "Pneumatik",
  hidrolik: "Hidrolik",
  software: "Software",
  lainnya: "Lainnya",
}

export const STATUS_TRANSITIONS: Record<LaporanStatus, LaporanStatus[]> = {
  reported: ["in_progress", "cancelled"],
  in_progress: ["waiting_part", "resolved", "cancelled"],
  waiting_part: ["in_progress", "resolved", "cancelled"],
  resolved: ["closed", "in_progress"],
  closed: [],
  cancelled: [],
}

export const ACTIVE_STATUSES: LaporanStatus[] = [
  "reported",
  "in_progress",
  "waiting_part",
]
```

## 5.3 `model/schema.ts`

```ts
import { z } from "zod"

import {
  KERUSAKAN_CATEGORIES,
  LAPORAN_PRIORITIES,
} from "./types"

export const laporanTeknikFormSchema = z.object({
  tanggalKejadian: z
    .string()
    .min(1, "Tanggal dan jam kejadian wajib diisi"),
  line: z
    .string()
    .trim()
    .min(1, "Line wajib diisi")
    .max(80, "Line maksimal 80 karakter"),
  area: z
    .string()
    .trim()
    .max(80, "Area maksimal 80 karakter")
    .optional(),
  machineId: z.string().min(1, "Pilih mesin yang rusak"),
  kategori: z.enum(KERUSAKAN_CATEGORIES),
  prioritas: z.enum(LAPORAN_PRIORITIES),
  deskripsi: z
    .string()
    .trim()
    .min(10, "Deskripsi minimal 10 karakter")
    .max(2000, "Deskripsi maksimal 2000 karakter"),
  tindakanSementara: z
    .string()
    .trim()
    .max(1000, "Tindakan sementara maksimal 1000 karakter")
    .optional(),
  teknisiNama: z
    .string()
    .trim()
    .max(120, "Nama teknisi maksimal 120 karakter")
    .optional(),
  downtimeMenit: z
    .number({ invalid_type_error: "Downtime wajib diisi" })
    .int("Downtime harus bilangan bulat")
    .min(0, "Downtime tidak boleh negatif")
    .max(10080, "Downtime maksimal 7 hari"),
})

export type LaporanTeknikFormValues = z.infer<typeof laporanTeknikFormSchema>
```

## 5.4 `data/reports-firestore.ts`

```ts
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import type { LaporanTeknikFormValues } from "../model/schema"
import type {
  LaporanStatus,
  LaporanTeknik,
  LaporanTeknikLog,
} from "../model/types"

export const LAPORAN_PROJECT_ID = "input-laporan-teknik"
const REPORTS_COLLECTION = "reports"
const LOGS_COLLECTION = "logs"

interface Actor {
  uid: string
  name: string
}

export function reportsRef() {
  return collection(db, "projects", LAPORAN_PROJECT_ID, REPORTS_COLLECTION)
}

export function reportRef(reportId: string) {
  return doc(db, "projects", LAPORAN_PROJECT_ID, REPORTS_COLLECTION, reportId)
}

export function logsRef(reportId: string) {
  return collection(
    db,
    "projects",
    LAPORAN_PROJECT_ID,
    REPORTS_COLLECTION,
    reportId,
    LOGS_COLLECTION
  )
}

function buildNomorLaporan(date: Date, documentId: string) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const suffix = documentId.slice(-6).toUpperCase()
  return `LT-${year}${month}-${suffix}`
}

function toTimestamp(value: string) {
  return Timestamp.fromDate(new Date(value))
}

export function subscribeReports(
  onData: (reports: LaporanTeknik[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const reportsQuery = query(
    reportsRef(),
    orderBy("createdAt", "desc"),
    limit(200)
  )

  return onSnapshot(
    reportsQuery,
    (snapshot) => {
      onData(
        snapshot.docs.map((item) => ({
          ...(item.data() as Omit<LaporanTeknik, "id">),
          id: item.id,
        }))
      )
    },
    (error) => onError?.(error)
  )
}

export function subscribeLogs(
  reportId: string,
  onData: (logs: LaporanTeknikLog[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const logsQuery = query(logsRef(reportId), orderBy("createdAt", "asc"))

  return onSnapshot(
    logsQuery,
    (snapshot) => {
      onData(
        snapshot.docs.map((item) => ({
          ...(item.data() as Omit<LaporanTeknikLog, "id">),
          id: item.id,
        }))
      )
    },
    (error) => onError?.(error)
  )
}

export async function createReport(
  values: LaporanTeknikFormValues,
  machineName: string,
  actor: Actor
) {
  const documentRef = doc(reportsRef())
  const logRef = doc(logsRef(documentRef.id))
  const batch = writeBatch(db)
  const now = new Date()

  batch.set(documentRef, {
    nomorLaporan: buildNomorLaporan(now, documentRef.id),
    tanggalKejadian: toTimestamp(values.tanggalKejadian),
    line: values.line.trim(),
    area: values.area?.trim() ?? "",
    machineId: values.machineId,
    machineName,
    kategori: values.kategori,
    prioritas: values.prioritas,
    deskripsi: values.deskripsi.trim(),
    tindakanSementara: values.tindakanSementara?.trim() ?? "",
    pelaporNama: actor.name,
    teknisiNama: values.teknisiNama?.trim() ?? "",
    status: "reported",
    downtimeMenit: values.downtimeMenit,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actor.uid,
    updatedBy: actor.uid,
  })

  batch.set(logRef, {
    fromStatus: null,
    toStatus: "reported",
    note: "Laporan dibuat",
    byUid: actor.uid,
    byName: actor.name,
    createdAt: serverTimestamp(),
  })

  await batch.commit()

  return documentRef.id
}

export async function updateReportStatus(input: {
  reportId: string
  fromStatus: LaporanStatus
  toStatus: LaporanStatus
  note?: string
  actor: Actor
}) {
  await updateDoc(reportRef(input.reportId), {
    status: input.toStatus,
    updatedAt: serverTimestamp(),
    updatedBy: input.actor.uid,
  })

  await addDoc(logsRef(input.reportId), {
    fromStatus: input.fromStatus,
    toStatus: input.toStatus,
    note: input.note?.trim() ?? "",
    byUid: input.actor.uid,
    byName: input.actor.name,
    createdAt: serverTimestamp(),
  })
}

export async function deleteReport(reportId: string) {
  await deleteDoc(reportRef(reportId))
}
```

`deleteReport` hanya menghapus dokumen laporan. Subkoleksi `logs` tidak ikut terhapus karena Firestore tidak melakukan cascade delete; log yang tertinggal tidak lagi dapat diakses dari UI dan tidak memengaruhi KPI. Jika suatu saat perlu bersih-bersih, buat script terpisah dengan Firebase Admin SDK yang membaca `logs` lalu menghapusnya per batch.

Catatan: `serverTimestamp()` pada `writeBatch` tetap diisi oleh server saat commit, jadi laporan dan log pertama tersimpan konsisten dalam satu operasi.

## 5.5 `data/machines-firestore.ts`

```ts
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import type { Machine } from "../model/types"

const MACHINES_COLLECTION = "machines"

export function machinesRef() {
  return collection(
    db,
    "projects",
    "input-laporan-teknik",
    MACHINES_COLLECTION
  )
}

export function machineRef(machineId: string) {
  return doc(
    db,
    "projects",
    "input-laporan-teknik",
    MACHINES_COLLECTION,
    machineId
  )
}

export function subscribeMachines(
  onData: (machines: Machine[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const machinesQuery = query(machinesRef(), orderBy("name", "asc"))

  return onSnapshot(
    machinesQuery,
    (snapshot) => {
      onData(
        snapshot.docs.map((item) => ({
          ...(item.data() as Omit<Machine, "id">),
          id: item.id,
        }))
      )
    },
    (error) => onError?.(error)
  )
}

export async function createMachine(input: {
  code: string
  name: string
  line: string
  area: string
  active: boolean
}) {
  await addDoc(machinesRef(), {
    ...input,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
}

export async function updateMachine(
  machineId: string,
  input: Partial<Omit<Machine, "id">>
) {
  await updateDoc(machineRef(machineId), {
    ...input,
    updatedAt: serverTimestamp(),
  })
}

export async function deleteMachine(machineId: string) {
  await deleteDoc(machineRef(machineId))
}
```

## 5.6 `hooks/use-laporan-teknik.ts`

```ts
"use client"

import { useEffect, useState } from "react"

import { subscribeMachines } from "../data/machines-firestore"
import { subscribeReports } from "../data/reports-firestore"
import type { LaporanTeknik, Machine } from "../model/types"

export function useLaporanTeknik() {
  const [reports, setReports] = useState<LaporanTeknik[]>([])
  const [machines, setMachines] = useState<Machine[]>([])
  const [loadingReports, setLoadingReports] = useState(true)
  const [loadingMachines, setLoadingMachines] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const unsubscribeReports = subscribeReports(
      (data) => {
        setReports(data)
        setLoadingReports(false)
      },
      (snapshotError) => {
        setError(snapshotError.message)
        setLoadingReports(false)
      }
    )

    const unsubscribeMachines = subscribeMachines(
      (data) => {
        setMachines(data)
        setLoadingMachines(false)
      },
      (snapshotError) => {
        setError(snapshotError.message)
        setLoadingMachines(false)
      }
    )

    return () => {
      unsubscribeReports()
      unsubscribeMachines()
    }
  }, [])

  return {
    reports,
    machines,
    loading: loadingReports || loadingMachines,
    error,
  }
}
```

## 5.7 `ui/dashboard.tsx`

```tsx
"use client"

import { useMemo, useState } from "react"
import { ClipboardList, Plus } from "lucide-react"
import { toast } from "sonner"

import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAuth } from "@/lib/firebase/auth-context"
import { getAccentClasses, type AccentColor } from "@/lib/constants/project-config"
import { cn } from "@/lib/utils"

import { useLaporanTeknik } from "../hooks/use-laporan-teknik"
import { ACTIVE_STATUSES } from "../model/constants"
import type { LaporanTeknik } from "../model/types"
import { KpiCards } from "./kpi-cards"
import { MachineMasterTab } from "./machine-master-tab"
import { ReportDetailSheet } from "./report-detail-sheet"
import { ReportFormDialog } from "./report-form-dialog"
import { ReportTable } from "./report-table"

interface DashboardProps {
  projectId: string
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: string
}

export function Dashboard({
  projectName,
  projectDescription,
  accentColor,
}: DashboardProps) {
  const accent = getAccentClasses(accentColor as AccentColor)
  const { user, userProfile } = useAuth()
  const { reports, machines, loading, error } = useLaporanTeknik()

  const [activeTab, setActiveTab] = useState("laporan")
  const [formOpen, setFormOpen] = useState(false)
  const [selectedReport, setSelectedReport] = useState<LaporanTeknik | null>(null)

  const actor = {
    uid: user?.uid ?? "",
    name: userProfile?.fullName ?? user?.email ?? "User",
  }

  const stats = useMemo(() => {
    const open = reports.filter((report) =>
      ACTIVE_STATUSES.includes(report.status)
    ).length

    const critical = reports.filter(
      (report) =>
        report.prioritas === "critical" &&
        report.status !== "closed" &&
        report.status !== "cancelled"
    ).length

    const now = new Date()
    const resolvedThisMonth = reports.filter((report) => {
      if (report.status !== "resolved" && report.status !== "closed") {
        return false
      }
      const updated = report.updatedAt?.toDate?.()
      return (
        updated !== undefined &&
        updated.getMonth() === now.getMonth() &&
        updated.getFullYear() === now.getFullYear()
      )
    }).length

    const downtime = reports.reduce(
      (total, report) =>
        report.status === "cancelled"
          ? total
          : total + (report.downtimeMenit || 0),
      0
    )

    return { open, critical, resolvedThisMonth, downtime }
  }, [reports])

  return (
    <div className="space-y-6">
      <ProjectDashboardHeader
        projectName={projectName}
        projectDescription={projectDescription}
        eyebrow="Input Laporan Teknik"
        iconElement={<ClipboardList className={cn("h-6 w-6", accent.text)} />}
        iconContainerClassName={accent.bg}
      />

      {error ? (
        <p className="text-sm text-destructive">
          Gagal memuat data: {error}
        </p>
      ) : null}

      <KpiCards stats={stats} />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="laporan">Daftar Laporan</TabsTrigger>
            <TabsTrigger value="mesin">Master Mesin</TabsTrigger>
            <TabsTrigger value="ringkasan">Ringkasan</TabsTrigger>
          </TabsList>

          {activeTab === "laporan" ? (
            <Button onClick={() => setFormOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              Laporan Baru
            </Button>
          ) : null}
        </div>

        <TabsContent value="laporan">
          <ReportTable
            reports={reports}
            loading={loading}
            onSelectReport={setSelectedReport}
          />
        </TabsContent>

        <TabsContent value="mesin">
          <MachineMasterTab
            machines={machines}
            loading={loading}
            onError={(message) => toast.error(message)}
          />
        </TabsContent>

        <TabsContent value="ringkasan">
          <div className="rounded-xl border p-6 text-sm text-muted-foreground">
            Ringkasan downtime per line dan mesin dapat ditambahkan pada
            iterasi berikutnya. KPI utama sudah tampil di atas.
          </div>
        </TabsContent>
      </Tabs>

      <ReportFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        machines={machines}
        actor={actor}
      />

      <ReportDetailSheet
        report={selectedReport}
        onOpenChange={(open) => {
          if (!open) setSelectedReport(null)
        }}
        actor={actor}
      />
    </div>
  )
}
```

## 5.8 `ui/kpi-cards.tsx`

```tsx
import { AlertTriangle, Clock, CheckCircle2, Wrench } from "lucide-react"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

interface KpiCardsProps {
  stats: {
    open: number
    critical: number
    resolvedThisMonth: number
    downtime: number
  }
}

export function KpiCards({ stats }: KpiCardsProps) {
  const items = [
    {
      label: "Laporan Aktif",
      value: stats.open,
      icon: Wrench,
      accent: "text-sky-600",
    },
    {
      label: "Kritis",
      value: stats.critical,
      icon: AlertTriangle,
      accent: "text-rose-600",
    },
    {
      label: "Selesai Bulan Ini",
      value: stats.resolvedThisMonth,
      icon: CheckCircle2,
      accent: "text-emerald-600",
    },
    {
      label: "Total Downtime",
      value: `${stats.downtime} menit`,
      icon: Clock,
      accent: "text-amber-600",
    },
  ]

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => (
        <Card key={item.label}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {item.label}
            </CardTitle>
            <item.icon className={`h-4 w-4 ${item.accent}`} />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold">{item.value}</div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
```

## 5.9 `ui/report-table.tsx`

```tsx
"use client"

import { useMemo, useState } from "react"
import { format } from "date-fns"
import { Search } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

import {
  PRIORITY_LABELS,
  STATUS_LABELS,
} from "../model/constants"
import type { LaporanStatus, LaporanTeknik } from "../model/types"

const STATUS_STYLES: Record<LaporanStatus, string> = {
  reported: "bg-sky-100 text-sky-800",
  in_progress: "bg-amber-100 text-amber-800",
  waiting_part: "bg-orange-100 text-orange-800",
  resolved: "bg-emerald-100 text-emerald-800",
  closed: "bg-slate-200 text-slate-700",
  cancelled: "bg-rose-100 text-rose-800",
}

interface ReportTableProps {
  reports: LaporanTeknik[]
  loading: boolean
  onSelectReport: (report: LaporanTeknik) => void
}

export function ReportTable({
  reports,
  loading,
  onSelectReport,
}: ReportTableProps) {
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("all")
  const [priority, setPriority] = useState("all")
  const [line, setLine] = useState("all")

  const lines = useMemo(
    () => Array.from(new Set(reports.map((report) => report.line))).sort(),
    [reports]
  )

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()

    return reports.filter((report) => {
      const matchesSearch =
        keyword.length === 0 ||
        report.nomorLaporan.toLowerCase().includes(keyword) ||
        report.machineName.toLowerCase().includes(keyword) ||
        report.deskripsi.toLowerCase().includes(keyword)

      const matchesStatus = status === "all" || report.status === status
      const matchesPriority =
        priority === "all" || report.prioritas === priority
      const matchesLine = line === "all" || report.line === line

      return matchesSearch && matchesStatus && matchesPriority && matchesLine
    })
  }, [reports, search, status, priority, line])

  if (loading) {
    return (
      <div className="rounded-xl border p-6 text-sm text-muted-foreground">
        Memuat laporan...
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari nomor, mesin, deskripsi..."
            className="pl-9"
          />
        </div>

        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger>
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Status</SelectItem>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={priority} onValueChange={setPriority}>
          <SelectTrigger>
            <SelectValue placeholder="Prioritas" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Prioritas</SelectItem>
            {Object.entries(PRIORITY_LABELS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={line} onValueChange={setLine}>
          <SelectTrigger>
            <SelectValue placeholder="Line" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Line</SelectItem>
            {lines.map((item) => (
              <SelectItem key={item} value={item}>
                {item}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nomor</TableHead>
              <TableHead>Tanggal</TableHead>
              <TableHead>Mesin</TableHead>
              <TableHead>Kategori</TableHead>
              <TableHead>Prioritas</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Downtime</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((report) => (
              <TableRow key={report.id}>
                <TableCell className="font-medium">
                  {report.nomorLaporan}
                </TableCell>
                <TableCell>
                  {report.tanggalKejadian
                    ? format(report.tanggalKejadian.toDate(), "dd MMM yyyy HH:mm")
                    : "-"}
                </TableCell>
                <TableCell>{report.machineName}</TableCell>
                <TableCell className="capitalize">{report.kategori}</TableCell>
                <TableCell>{PRIORITY_LABELS[report.prioritas]}</TableCell>
                <TableCell>
                  <Badge className={STATUS_STYLES[report.status]}>
                    {STATUS_LABELS[report.status]}
                  </Badge>
                </TableCell>
                <TableCell>{report.downtimeMenit} menit</TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onSelectReport(report)}
                  >
                    Detail
                  </Button>
                </TableCell>
              </TableRow>
            ))}

            {filtered.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className="py-8 text-center text-sm text-muted-foreground"
                >
                  Belum ada laporan yang cocok.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>

      <p className="text-xs text-muted-foreground">
        Menampilkan {filtered.length} dari {reports.length} laporan terbaru.
      </p>
    </div>
  )
}
```

## 5.10 `ui/report-form-dialog.tsx`

```tsx
"use client"

import { useEffect } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

import { createReport } from "../data/reports-firestore"
import { CATEGORY_LABELS, PRIORITY_LABELS } from "../model/constants"
import {
  laporanTeknikFormSchema,
  type LaporanTeknikFormValues,
} from "../model/schema"
import {
  KERUSAKAN_CATEGORIES,
  LAPORAN_PRIORITIES,
  type Machine,
} from "../model/types"

const DEFAULT_VALUES: LaporanTeknikFormValues = {
  tanggalKejadian: "",
  line: "",
  area: "",
  machineId: "",
  kategori: "mekanik",
  prioritas: "medium",
  deskripsi: "",
  tindakanSementara: "",
  teknisiNama: "",
  downtimeMenit: 0,
}

interface ReportFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  machines: Machine[]
  actor: { uid: string; name: string }
}

export function ReportFormDialog({
  open,
  onOpenChange,
  machines,
  actor,
}: ReportFormDialogProps) {
  const form = useForm<LaporanTeknikFormValues>({
    resolver: zodResolver(laporanTeknikFormSchema),
    defaultValues: DEFAULT_VALUES,
  })

  useEffect(() => {
    if (open) form.reset(DEFAULT_VALUES)
  }, [open, form])

  async function onSubmit(values: LaporanTeknikFormValues) {
    const machine = machines.find((item) => item.id === values.machineId)

    if (!machine) {
      toast.error("Mesin tidak ditemukan. Pilih mesin dari daftar.")
      return
    }

    try {
      await createReport(values, machine.name, actor)
      toast.success("Laporan kerusakan berhasil dibuat.")
      onOpenChange(false)
    } catch (error) {
      console.error("Create report error:", error)
      toast.error("Gagal membuat laporan. Coba lagi.")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Laporan Kerusakan Baru</DialogTitle>
          <DialogDescription>
            Catat kerusakan mesin beserta dampak downtime-nya.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="tanggalKejadian"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tanggal dan Jam Kejadian</FormLabel>
                    <FormControl>
                      <Input type="datetime-local" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="downtimeMenit"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Downtime (menit)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        value={field.value}
                        onChange={(event) =>
                          field.onChange(Number(event.target.value))
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="line"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Line</FormLabel>
                    <FormControl>
                      <Input placeholder="Contoh: Line 3" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="area"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Area (opsional)</FormLabel>
                    <FormControl>
                      <Input placeholder="Contoh: Area Filling" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="machineId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Mesin</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={(value) => {
                        field.onChange(value)
                        const machine = machines.find(
                          (item) => item.id === value
                        )
                        if (machine) {
                          form.setValue("line", machine.line)
                          form.setValue("area", machine.area)
                        }
                      }}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Pilih mesin" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {machines
                          .filter((machine) => machine.active)
                          .map((machine) => (
                            <SelectItem key={machine.id} value={machine.id}>
                              {machine.code} — {machine.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="teknisiNama"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Teknisi (opsional)</FormLabel>
                    <FormControl>
                      <Input placeholder="Nama teknisi" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="kategori"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Kategori Kerusakan</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {KERUSAKAN_CATEGORIES.map((category) => (
                          <SelectItem key={category} value={category}>
                            {CATEGORY_LABELS[category]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="prioritas"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Prioritas</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {LAPORAN_PRIORITIES.map((priority) => (
                          <SelectItem key={priority} value={priority}>
                            {PRIORITY_LABELS[priority]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="deskripsi"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Deskripsi Kerusakan</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={4}
                      placeholder="Jelaskan gejala, bagian yang rusak, dan dampaknya..."
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="tindakanSementara"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tindakan Sementara (opsional)</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={3}
                      placeholder="Tindakan yang sudah dilakukan..."
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting
                  ? "Menyimpan..."
                  : "Simpan Laporan"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
```

Saat user memilih mesin, `line` dan `area` otomatis terisi dari master mesin. User masih bisa mengubahnya bila lokasi aktual berbeda; nilai ini disalin ke laporan sebagai snapshot.

## 5.11 `ui/report-detail-sheet.tsx`

```tsx
"use client"

import { useEffect, useState } from "react"
import { format } from "date-fns"
import { Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { useAuth } from "@/lib/firebase/auth-context"

import {
  deleteReport,
  subscribeLogs,
  updateReportStatus,
} from "../data/reports-firestore"
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  STATUS_TRANSITIONS,
} from "../model/constants"
import type {
  LaporanStatus,
  LaporanTeknik,
  LaporanTeknikLog,
} from "../model/types"

interface ReportDetailSheetProps {
  report: LaporanTeknik | null
  onOpenChange: (open: boolean) => void
  actor: { uid: string; name: string }
}

export function ReportDetailSheet({
  report,
  onOpenChange,
  actor,
}: ReportDetailSheetProps) {
  const [logs, setLogs] = useState<LaporanTeknikLog[]>([])
  const [updating, setUpdating] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const { userProfile } = useAuth()
  const isAdmin = userProfile?.role === "admin"
  const reportId = report?.id

  useEffect(() => {
    if (!reportId) {
      setLogs([])
      return
    }

    const unsubscribe = subscribeLogs(
      reportId,
      setLogs,
      (error) => console.error("Subscribe logs error:", error)
    )

    return () => unsubscribe()
  }, [reportId])

  if (!report) return null

  const transitions = STATUS_TRANSITIONS[report.status]

  async function handleStatus(nextStatus: LaporanStatus) {
    setUpdating(true)
    try {
      await updateReportStatus({
        reportId: report.id,
        fromStatus: report.status,
        toStatus: nextStatus,
        actor,
      })
      toast.success(`Status diubah menjadi ${STATUS_LABELS[nextStatus]}.`)
    } catch (error) {
      console.error("Update status error:", error)
      toast.error("Gagal mengubah status laporan.")
    } finally {
      setUpdating(false)
    }
  }

  async function handleDelete() {
    if (!isAdmin) return

    const confirmed = window.confirm(
      `Hapus laporan ${report.nomorLaporan}? Tindakan ini tidak bisa dibatalkan.`
    )

    if (!confirmed) return

    setDeleting(true)
    try {
      await deleteReport(report.id)
      toast.success("Laporan dihapus.")
      onOpenChange(false)
    } catch (error) {
      console.error("Delete report error:", error)
      toast.error("Gagal menghapus laporan.")
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Sheet open={Boolean(report)} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{report.nomorLaporan}</SheetTitle>
          <SheetDescription>
            {report.machineName} · {report.line}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{STATUS_LABELS[report.status]}</Badge>
            <Badge variant="outline">
              {PRIORITY_LABELS[report.prioritas]}
            </Badge>
            <span className="text-sm text-muted-foreground">
              Downtime: {report.downtimeMenit} menit
            </span>
          </div>

          <dl className="grid gap-3 text-sm">
            <div>
              <dt className="text-muted-foreground">Tanggal kejadian</dt>
              <dd>
                {report.tanggalKejadian
                  ? format(report.tanggalKejadian.toDate(), "dd MMMM yyyy HH:mm")
                  : "-"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Kategori</dt>
              <dd className="capitalize">{report.kategori}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Deskripsi</dt>
              <dd className="whitespace-pre-wrap">{report.deskripsi}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Tindakan sementara</dt>
              <dd className="whitespace-pre-wrap">
                {report.tindakanSementara || "-"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Pelapor</dt>
              <dd>{report.pelaporNama}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Teknisi</dt>
              <dd>{report.teknisiNama || "-"}</dd>
            </div>
          </dl>

          {transitions.length > 0 ? (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Ubah status</h3>
              <div className="flex flex-wrap gap-2">
                {transitions.map((status) => (
                  <Button
                    key={status}
                    size="sm"
                    variant="outline"
                    disabled={updating}
                    onClick={() => handleStatus(status)}
                  >
                    {STATUS_LABELS[status]}
                  </Button>
                ))}
              </div>
            </div>
          ) : null}

          {isAdmin ? (
            <div className="rounded-lg border border-destructive/30 p-3">
              <p className="text-sm font-medium">Zona admin</p>
              <p className="mb-2 text-xs text-muted-foreground">
                Hapus laporan yang salah input atau duplikat. Riwayat status
                laporan ikut tidak dapat diakses setelah laporan dihapus.
              </p>
              <Button
                variant="destructive"
                size="sm"
                disabled={deleting}
                onClick={handleDelete}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                {deleting ? "Menghapus..." : "Hapus Laporan"}
              </Button>
            </div>
          ) : null}

          <div className="space-y-3">
            <h3 className="text-sm font-semibold">Riwayat</h3>
            <ol className="space-y-3 border-l pl-4">
              {logs.map((log) => (
                <li key={log.id} className="text-sm">
                  <p className="font-medium">
                    {STATUS_LABELS[log.toStatus]}
                    {log.fromStatus
                      ? ` (dari ${STATUS_LABELS[log.fromStatus]})`
                      : ""}
                  </p>
                  <p className="text-muted-foreground">
                    {log.byName}
                    {log.createdAt
                      ? ` · ${format(log.createdAt.toDate(), "dd MMM yyyy HH:mm")}`
                      : ""}
                  </p>
                  {log.note ? <p>{log.note}</p> : null}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
```

## 5.12 `ui/machine-master-tab.tsx`

```tsx
"use client"

import { useState } from "react"
import { Pencil, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

import {
  createMachine,
  deleteMachine,
  updateMachine,
} from "../data/machines-firestore"
import type { Machine } from "../model/types"

interface MachineMasterTabProps {
  machines: Machine[]
  loading: boolean
  onError: (message: string) => void
}

export function MachineMasterTab({
  machines,
  loading,
  onError,
}: MachineMasterTabProps) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState<Machine | null>(null)
  const [form, setForm] = useState({
    code: "",
    name: "",
    line: "",
    area: "",
    active: true,
  })

  function openCreateDialog() {
    setEditing(null)
    setForm({ code: "", name: "", line: "", area: "", active: true })
    setOpen(true)
  }

  function openEditDialog(machine: Machine) {
    setEditing(machine)
    setForm({
      code: machine.code,
      name: machine.name,
      line: machine.line,
      area: machine.area,
      active: machine.active,
    })
    setOpen(true)
  }

  async function handleSave() {
    if (!form.code.trim() || !form.name.trim() || !form.line.trim()) {
      toast.error("Kode, nama, dan line wajib diisi.")
      return
    }

    const payload = {
      code: form.code.trim(),
      name: form.name.trim(),
      line: form.line.trim(),
      area: form.area.trim(),
      active: form.active,
    }

    setSaving(true)
    try {
      if (editing) {
        await updateMachine(editing.id, payload)
        toast.success("Mesin berhasil diperbarui.")
      } else {
        await createMachine(payload)
        toast.success("Mesin berhasil ditambahkan.")
      }
      setOpen(false)
      setEditing(null)
      setForm({ code: "", name: "", line: "", area: "", active: true })
    } catch (error) {
      console.error("Save machine error:", error)
      onError(
        editing ? "Gagal memperbarui mesin." : "Gagal menambahkan mesin."
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(machine: Machine) {
    const confirmed = window.confirm(
      `Hapus mesin ${machine.code} — ${machine.name}? Laporan lama tetap menyimpan nama mesin sebagai snapshot.`
    )

    if (!confirmed) return

    try {
      await deleteMachine(machine.id)
      toast.success("Mesin dihapus.")
    } catch (error) {
      console.error("Delete machine error:", error)
      onError("Gagal menghapus mesin.")
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border p-6 text-sm text-muted-foreground">
        Memuat master mesin...
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={openCreateDialog}>
          <Plus className="mr-2 h-4 w-4" />
          Tambah Mesin
        </Button>
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kode</TableHead>
              <TableHead>Nama</TableHead>
              <TableHead>Line</TableHead>
              <TableHead>Area</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {machines.map((machine) => (
              <TableRow key={machine.id}>
                <TableCell className="font-medium">{machine.code}</TableCell>
                <TableCell>{machine.name}</TableCell>
                <TableCell>{machine.line}</TableCell>
                <TableCell>{machine.area || "-"}</TableCell>
                <TableCell>{machine.active ? "Aktif" : "Nonaktif"}</TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Ubah mesin ${machine.code}`}
                      onClick={() => openEditDialog(machine)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Hapus mesin ${machine.code}`}
                      onClick={() => handleDelete(machine)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}

            {machines.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-8 text-center text-sm text-muted-foreground"
                >
                  Belum ada master mesin.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? `Ubah Mesin ${editing.code}` : "Tambah Mesin"}
            </DialogTitle>
          </DialogHeader>

          <div className="grid gap-3">
            <Input
              placeholder="Kode mesin, contoh COOLER-01"
              value={form.code}
              onChange={(event) =>
                setForm((current) => ({ ...current, code: event.target.value }))
              }
            />
            <Input
              placeholder="Nama mesin"
              value={form.name}
              onChange={(event) =>
                setForm((current) => ({ ...current, name: event.target.value }))
              }
            />
            <Input
              placeholder="Line"
              value={form.line}
              onChange={(event) =>
                setForm((current) => ({ ...current, line: event.target.value }))
              }
            />
            <Input
              placeholder="Area (opsional)"
              value={form.area}
              onChange={(event) =>
                setForm((current) => ({ ...current, area: event.target.value }))
              }
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-input"
                checked={form.active}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    active: event.target.checked,
                  }))
                }
              />
              Mesin aktif dan bisa dipilih di form laporan
            </label>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
```

## 5.13 `index.ts`

```ts
export { Dashboard as InputLaporanTeknikDashboard } from "./ui/dashboard"
```

## 5.14 Integrasi dispatcher dan barrel export

`components/dashboard/index.ts` sudah mengekspor dashboard ini:

```ts
export { InputLaporanTeknikDashboard } from "@/features/input-laporan-teknik"
```

Pastikan `app/(dashboard)/projects/[id]/page.tsx` masih memiliki branch berikut:

```tsx
} else if (project.id === "input-laporan-teknik") {
  dashboard = (
    <InputLaporanTeknikDashboard
      projectId={project.id}
      projectName={project.name}
      projectDescription={project.description}
      iconName={project.iconName}
      accentColor={project.accentColor}
    />
  )
}
```

Jika kamu membuat fitur dari nol, tambahkan branch di atas sebelum `else` fallback dan tambahkan export di `components/dashboard/index.ts`.

## 5.15 Perbaiki seed project

`lib/firebase/seed-projects.ts` saat ini memakai nilai yang tidak valid:

```ts
category: "operations",
accentColor: "blue",
```

`PROJECT_CATEGORIES` tidak memiliki `operations`, dan `ACCENT_COLORS` tidak memiliki `blue`. Akibatnya `getAccentClasses("blue")` mengembalikan `undefined` dan dashboard bisa crash. Ganti menjadi:

```ts
{
  id: "input-laporan-teknik",
  name: "Input Laporan Teknik",
  description: "Input dan pemantauan laporan perbaikan serta pemeliharaan mesin.",
  iconName: "ClipboardList",
  category: "reporting" as const,
  accentColor: "sky" as const,
  status: "active",
  statusReason: "",
  order: 15,
}
```

Nilai `reporting` dan `sky` sudah ada di konstanta repo.

## 5.16 Hapus file lama

Setelah tipe dan data layer baru selesai:

```bash
git rm features/input-laporan-teknik/data/laporan-teknik-firestore.ts
```

Pastikan tidak ada import yang masih mengarah ke file tersebut:

```bash
rg "laporan-teknik-firestore|LaporanTeknikItem|StatusLaporanTeknik" features app
```

---

# 6. Firestore Rules dan Indexes

## 6.1 Patch `firebase/firestore.rules`

Tambahkan blok berikut setelah blok APAR:

```javascript
// ---- Input Laporan Teknik: proyek input-laporan-teknik ----

match /projects/input-laporan-teknik/reports/{reportId} {
  allow read: if isSignedIn();
  allow create, update: if isSignedIn();
  allow delete: if isAdmin();
}

match /projects/input-laporan-teknik/reports/{reportId}/logs/{logId} {
  allow read: if isSignedIn();
  allow create: if isSignedIn();
  allow update, delete: if false;
}

match /projects/input-laporan-teknik/machines/{machineId} {
  allow read: if isSignedIn();
  allow write: if isSignedIn();
}
```

Lalu ubah catch-all di bagian bawah:

```javascript
match /projects/{projectId}/{document=**} {
  allow read, write: if projectId != 'apar-management'
    && projectId != 'input-laporan-teknik';
}
```

Tanpa perubahan catch-all ini, rule baru tidak akan membatasi apa pun karena Firestore menggabungkan semua rule yang cocok dengan logika OR.

## 6.2 Indexes opsional

Untuk MVP dengan filter client-side, belum ada composite index yang wajib. Jika nanti query dipindahkan ke server, tambahkan ke `firebase/firestore.indexes.json`:

```json
{
  "indexes": [
    {
      "collectionGroup": "reports",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "status", "order": "ASCENDING" },
        { "fieldPath": "createdAt", "order": "DESCENDING" }
      ]
    },
    {
      "collectionGroup": "reports",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "prioritas", "order": "ASCENDING" },
        { "fieldPath": "createdAt", "order": "DESCENDING" }
      ]
    }
  ]
}
```

## 6.3 Verifikasi rules

```bash
node -e "JSON.parse(require('fs').readFileSync('firebase/firestore.indexes.json','utf8'))"
pnpm deploy:firebase:dry
```

`deploy:firebase:dry` hanya simulasi. Deploy nyata memerlukan persetujuan eksplisit sesuai `AGENTS.md`.

---

# 7. Testing dan QA

## 7.1 Unit test schema

Buat `features/input-laporan-teknik/model/schema.test.ts`:

```ts
import assert from "node:assert/strict"
import test from "node:test"

import { laporanTeknikFormSchema } from "./schema"

const validInput = {
  tanggalKejadian: "2026-11-20T08:30",
  line: "Line 3",
  area: "Area Filling",
  machineId: "machine-1",
  kategori: "mekanik" as const,
  prioritas: "high" as const,
  deskripsi: "Bearing conveyor aus dan menimbulkan suara kasar.",
  tindakanSementara: "Conveyor dihentikan sementara.",
  teknisiNama: "Budi",
  downtimeMenit: 45,
}

test("schema menerima laporan yang valid", () => {
  const result = laporanTeknikFormSchema.safeParse(validInput)
  assert.equal(result.success, true)
})

test("schema menolak deskripsi yang terlalu pendek", () => {
  const result = laporanTeknikFormSchema.safeParse({
    ...validInput,
    deskripsi: "rusak",
  })
  assert.equal(result.success, false)
})

test("schema menolak downtime negatif", () => {
  const result = laporanTeknikFormSchema.safeParse({
    ...validInput,
    downtimeMenit: -1,
  })
  assert.equal(result.success, false)
})
```

## 7.2 Unit test transisi status

Buat `features/input-laporan-teknik/model/constants.test.ts`:

```ts
import assert from "node:assert/strict"
import test from "node:test"

import { STATUS_TRANSITIONS } from "./constants"

test("reported hanya boleh ke in_progress atau cancelled", () => {
  assert.deepEqual(STATUS_TRANSITIONS.reported, ["in_progress", "cancelled"])
})

test("closed tidak punya transisi", () => {
  assert.deepEqual(STATUS_TRANSITIONS.closed, [])
})

test("resolved bisa kembali ke in_progress", () => {
  assert.ok(STATUS_TRANSITIONS.resolved.includes("in_progress"))
})
```

## 7.3 Menjalankan test

```bash
pnpm exec tsx --test features/input-laporan-teknik/model/schema.test.ts features/input-laporan-teknik/model/constants.test.ts
```

## 7.4 QA manual

- [ ] Buka `/projects/input-laporan-teknik` sebagai user biasa.
- [ ] Tambah master mesin baru dan pastikan muncul di dropdown form.
- [ ] Ubah nama mesin, lalu buat laporan baru; nama terbaru yang tersimpan.
- [ ] Nonaktifkan mesin; mesin hilang dari dropdown form laporan baru.
- [ ] Buat laporan; nomor laporan terbentuk dan status awal `reported`.
- [ ] Buka detail; pastikan log "Laporan dibuat" muncul.
- [ ] Ubah status ke `in_progress`, lalu `waiting_part`, lalu `resolved`.
- [ ] Pastikan tombol status yang muncul hanya sesuai `STATUS_TRANSITIONS`.
- [ ] Filter status, prioritas, dan line; coba pencarian nomor/mesin/deskripsi.
- [ ] Refresh halaman; data tetap ada.
- [ ] Login sebagai admin; tombol hapus laporan tersedia.
- [ ] Login sebagai user biasa; tombol hapus laporan tidak tersedia.
- [ ] Cek KPI open, critical, resolved bulan ini, dan total downtime.
- [ ] Buka di ukuran layar kecil; tabel bisa di-scroll horizontal.

## 7.5 Verifikasi kode

```bash
pnpm lint
pnpm typecheck
pnpm build
```

Urutan ini wajib dijalankan sebelum menganggap pekerjaan selesai.

---

# 8. Deploy

## 8.1 Deploy aplikasi ke Vercel

1. Commit dan push perubahan ke branch `main`.
2. Pastikan deployment Vercel memakai commit terbaru, bukan deployment lama.
3. Tunggu build selesai; cek log build jika gagal.
4. Buka URL production dan lakukan smoke test.

## 8.2 Deploy Firestore rules

```bash
pnpm deploy:firebase:dry
pnpm deploy:firebase:rules
```

Perintah ini memerlukan persetujuan eksplisit karena menyentuh rules production. Pastikan tidak ada perubahan lain yang belum diuji.

## 8.3 Smoke test production

- [ ] Login berhasil.
- [ ] Dashboard Input Laporan Teknik terbuka.
- [ ] Create laporan berhasil.
- [ ] Update status berhasil.
- [ ] Data muncul setelah refresh.
- [ ] User non-admin tidak bisa menghapus laporan.
- [ ] Tidak ada error `permission-denied` di console browser.

---

# 9. Troubleshooting

| Gejala | Penyebab umum | Solusi |
|---|---|---|
| `permission-denied` saat membaca laporan | Rules belum dideploy atau catch-all masih terbuka | Deploy rules; pastikan catch-all mengecualikan `input-laporan-teknik` |
| `permission-denied` saat menulis | Path rules tidak cocok dengan path data | Samakan ID project dan nama koleksi |
| `The query requires an index` | Query memakai `where` + `orderBy` | Tambahkan composite index dari link error |
| `accent.text` undefined | `accentColor` tidak ada di `ACCENT_COLORS` | Gunakan `sky`, `emerald`, `amber`, dan nilai valid lainnya |
| Nomor laporan duplikat | Potongan document ID terlalu pendek | Perbesar suffix menjadi 8 karakter atau gunakan counter |
| Tanggal bergeser | Zona waktu `datetime-local` | Gunakan `Timestamp.fromDate(new Date(value))`; tampilkan dengan `date-fns` |
| Form tidak bisa submit | `machineId` kosong atau mesin nonaktif | Pastikan master mesin aktif dan dipilih |
| `useAuth` user null | Komponen dirender di luar AuthProvider | Pastikan dashboard berada di route `(dashboard)` |
| Build gagal karena tipe | Import tipe salah atau file lama masih dipakai | Jalankan `pnpm typecheck`; hapus file lama |
| Vercel membangun commit lama | Redeploy deployment lama | Pilih deployment commit terbaru lalu Redeploy |

---

# 10. Lampiran

## 10.1 Struktur file akhir

```text
features/input-laporan-teknik/
├── index.ts
├── model/
│   ├── types.ts
│   ├── constants.ts
│   ├── schema.ts
│   ├── schema.test.ts
│   └── constants.test.ts
├── data/
│   ├── reports-firestore.ts
│   └── machines-firestore.ts
├── hooks/
│   └── use-laporan-teknik.ts
└── ui/
    ├── dashboard.tsx
    ├── kpi-cards.tsx
    ├── report-table.tsx
    ├── report-form-dialog.tsx
    ├── report-detail-sheet.tsx
    └── machine-master-tab.tsx
```

## 10.2 Contoh dokumen laporan

```json
{
  "nomorLaporan": "LT-202611-A1B2C3",
  "tanggalKejadian": "Timestamp(2026-11-20T01:30:00Z)",
  "line": "Line 3",
  "area": "Area Filling",
  "machineId": "xYz123",
  "machineName": "Cooler Conveyor 01",
  "kategori": "mekanik",
  "prioritas": "high",
  "deskripsi": "Bearing conveyor aus dan menimbulkan suara kasar.",
  "tindakanSementara": "Conveyor dihentikan sementara.",
  "pelaporNama": "Arif",
  "teknisiNama": "Budi",
  "status": "reported",
  "downtimeMenit": 45,
  "createdAt": "Timestamp",
  "updatedAt": "Timestamp",
  "createdBy": "uid-user",
  "updatedBy": "uid-user"
}
```

## 10.3 Checklist implementasi

- [ ] Types dan konstanta status dibuat.
- [ ] Schema Zod dan test schema dibuat.
- [ ] Data layer reports dan machines dibuat.
- [ ] Hook `useLaporanTeknik` dibuat.
- [ ] Dashboard, KPI, tabel, form, detail, dan master mesin dibuat.
- [ ] Master mesin mendukung tambah, ubah, nonaktifkan, dan hapus.
- [ ] Tombol hapus laporan hanya tampil untuk admin.
- [ ] Barrel export dan dispatcher terhubung.
- [ ] Seed project memakai `category: "reporting"` dan `accentColor: "sky"`.
- [ ] File lama `laporan-teknik-firestore.ts` dihapus.
- [ ] Rules ditambahkan dan catch-all dikecualikan.
- [ ] `pnpm lint`, `pnpm typecheck`, dan `pnpm build` lulus.
- [ ] QA manual selesai.
- [ ] Deploy Vercel dan Firebase rules selesai.

## 10.4 Referensi file repo

| File | Referensi |
|---|---|
| `app/(dashboard)/projects/[id]/page.tsx` | Dispatcher proyek |
| `components/dashboard/index.ts` | Barrel dashboard |
| `features/apar-management/` | Contoh fitur dengan rules ketat |
| `features/production-flow/` | Contoh struktur data/model/ui besar |
| `lib/firebase/seed-projects.ts` | Seed metadata project |
| `lib/firebase/activity.ts` | Pola activity log |
| `firebase/firestore.rules` | Rules dan catch-all |
| `features/power-monitoring/` | Contoh fitur dengan banyak test |
| `docs/tutorial-input-laporan-teknik.md` | Sumber tutorial ini |

---

Selesai. Setelah mengikuti tutorial ini, fitur Input Laporan Teknik siap dipakai untuk mencatat kerusakan mesin, melacak status perbaikan, dan mengukur downtime.
