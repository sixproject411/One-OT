Berikut planning lengkap yang bisa kamu **copy-paste ke AI coding agent**. Aku buat formatnya seperti PRD + technical implementation plan, supaya agent bisa langsung eksekusi tanpa banyak tafsir. Prinsip desainnya: **exception-based input**, progressive disclosure, dan satu kali input menghasilkan absensi + MPP. Progressive disclosure cocok karena fitur lanjutan hanya dimunculkan saat dibutuhkan, sehingga form kompleks jadi lebih mudah dipelajari dan lebih minim error. ([Nielsen Norman Group][1])

---

# PRD & Implementation Plan

## Project: Sistem Absensi Cepat & Alokasi MPP TK Produksi

## 1. Tujuan Project

Bangun aplikasi web untuk membantu kashift produksi mengisi **absensi manual TK** dan **alokasi MPP manpower** dalam satu alur input yang sederhana.

Saat ini kashift harus mengisi dua dokumen/format terpisah:

1. Absensi manual TK produksi
2. MPP / alokasi manpower harian

Masalah utama:

* input ganda,
* rawan selisih antara absensi dan MPP,
* rekap manual memakan waktu,
* data sulit dianalisis,
* kashift terbebani pekerjaan administratif.

Solusi yang diinginkan:

> Kashift cukup input satu kali, sistem otomatis menghasilkan absensi manual, rekap MPP, rekap HK/HL/HT, dan alokasi kegiatan.

Target UX:

> Kashift tidak perlu mengisi semua data dari nol. Sistem harus otomatis mengisi kondisi normal, lalu kashift hanya mengubah data yang berbeda dari kondisi normal.

Konsep ini memakai pendekatan **exception-based input**. Default semua TK dianggap hadir dan bekerja di line asal. Kashift hanya mengubah data untuk TK yang sakit, izin, cuti, pindah line, recoding, forklift, checker, cleaning, atau alokasi lain-lain. Pendekatan exception management dalam operasi shift berguna karena supervisor tidak mengatur ulang semua hal dari nol, tetapi menangani gap, coverage, dan resource sharing berdasarkan kondisi nyata. ([ICRONWFM][2])

---

## 2. Scope MVP

### In Scope MVP

Bangun fitur berikut:

1. Login sederhana berbasis role
2. Master data TK
3. Master line produksi
4. Master regu
5. Master shift
6. Master status absensi
7. Master kategori kegiatan/alokasi
8. Form absensi cepat berbasis tanggal, shift, regu, dan line
9. Default otomatis: Hadir + In Line
10. Edit exception per TK
11. Bulk update beberapa TK sekaligus
12. Rekap otomatis absensi dan MPP
13. Simpan draft
14. Submit final
15. Export Excel sederhana
16. Dashboard rekap harian

### Out of Scope MVP

Jangan kerjakan dulu:

1. Integrasi ProInt penuh
2. Payroll
3. Approval bertingkat kompleks
4. Notifikasi WhatsApp
5. Tracking jam mulai dan jam selesai per kegiatan
6. Output quantity per TK
7. Mobile app native
8. Analytics berat
9. Integrasi ERP/Oracle
10. OCR/import otomatis dari Excel lama

Fokus MVP adalah membuat kashift merasa:

> “Ini lebih cepat dari Excel.”

---

## 3. Role User

### Admin

Bisa:

* kelola master TK,
* kelola line,
* kelola regu,
* kelola shift,
* kelola status absensi,
* kelola kategori kegiatan,
* lihat semua laporan,
* export data,
* unlock/edit data jika diperlukan.

### Kashift

Bisa:

* input absensi dan MPP untuk regu/line/shift miliknya,
* simpan draft,
* submit,
* lihat rekap miliknya,
* export laporan miliknya.

### Viewer / SPV / Manager

Bisa:

* lihat dashboard,
* filter per tanggal, shift, regu, line,
* export laporan,
* tidak bisa edit data.

---

## 4. Core Business Logic

### Prinsip Utama

Sistem harus bekerja seperti ini:

```text
Pilih tanggal, shift, regu, line
        ↓
Sistem load daftar TK aktif sesuai master assignment
        ↓
Semua TK otomatis diset:
- status_absensi = HADIR
- working_hours = jam normal shift
- allocation_type = IN_LINE
- target_line = home_line
        ↓
Kashift hanya ubah exception
        ↓
Sistem otomatis hitung:
- total hadir
- total tidak hadir
- HK hadir
- HL hadir
- HT hadir
- in line
- alokasi lain-lain
- bantuan ke line lain
        ↓
Submit
        ↓
Generate rekap Absensi + MPP
```

### Rule Default

Saat form dibuat:

```text
attendance_status = HADIR
working_hours = default shift hours, misalnya 7
allocation_type = IN_LINE
target_line_id = same as home_line_id
note = empty
```

### Rule Status Tidak Hadir

Jika status dipilih:

* SAKIT
* IZIN
* IJT
* CUTI
* CUTI HAID
* CUTI MELAHIRKAN
* OFF
* ALPHA

Maka otomatis:

```text
working_hours = 0
allocation_type = null
target_line_id = null
activity_note = optional/required sesuai jenis status
```

### Rule Status Hadir

Jika status = HADIR:

```text
working_hours wajib > 0
allocation_type wajib diisi
target_line wajib diisi
```

Default-nya tetap:

```text
allocation_type = IN_LINE
target_line = home_line
```

### Rule Bantu Line Lain

Jika allocation_type = BANTU_LINE_LAIN:

```text
target_line_id wajib diisi
target_line_id boleh berbeda dari home_line_id
note optional
```

### Rule Lain-lain

Jika allocation_type = LAIN_LAIN:

```text
note wajib diisi
```

### Rule Kegiatan Khusus

Untuk kegiatan seperti:

* Recoding
* Tempel stiker
* Sortir / Rework
* Cleaning / Sanitasi
* Stock cream
* Ke admin
* Ke HRD / Umum

Maka data masuk ke rekap alokasi lain-lain.

---

## 5. Data Model

Gunakan relational database. Rekomendasi: PostgreSQL.

### Table: users

```sql
id UUID PRIMARY KEY
name TEXT NOT NULL
email TEXT UNIQUE NOT NULL
password_hash TEXT NOT NULL
role TEXT NOT NULL -- ADMIN, KASHIFT, VIEWER
is_active BOOLEAN DEFAULT TRUE
created_at TIMESTAMP DEFAULT now()
updated_at TIMESTAMP DEFAULT now()
```

### Table: production_lines

```sql
id UUID PRIMARY KEY
line_code TEXT NOT NULL -- contoh: L09, L17, L18
line_name TEXT NOT NULL -- contoh: Line 09
area TEXT DEFAULT 'WAFER'
is_active BOOLEAN DEFAULT TRUE
created_at TIMESTAMP DEFAULT now()
updated_at TIMESTAMP DEFAULT now()
```

### Table: teams

```sql
id UUID PRIMARY KEY
team_code TEXT NOT NULL -- RG1, RG2, RG3
team_name TEXT NOT NULL
is_active BOOLEAN DEFAULT TRUE
created_at TIMESTAMP DEFAULT now()
updated_at TIMESTAMP DEFAULT now()
```

### Table: shifts

```sql
id UUID PRIMARY KEY
shift_code TEXT NOT NULL -- SHIFT_1, SHIFT_2, SHIFT_3
shift_name TEXT NOT NULL -- Shift 1, Shift 2, Shift 3
start_time TIME
end_time TIME
default_working_hours NUMERIC DEFAULT 7
is_active BOOLEAN DEFAULT TRUE
created_at TIMESTAMP DEFAULT now()
updated_at TIMESTAMP DEFAULT now()
```

### Table: employees

```sql
id UUID PRIMARY KEY
employee_no TEXT UNIQUE NOT NULL
employee_name TEXT NOT NULL
employee_type TEXT NOT NULL -- HK, HL, HT
employment_status TEXT DEFAULT 'ACTIVE' -- ACTIVE, RESIGN, MUTATION, INACTIVE
is_active BOOLEAN DEFAULT TRUE
created_at TIMESTAMP DEFAULT now()
updated_at TIMESTAMP DEFAULT now()
```

### Table: employee_assignments

Dipakai karena TK bisa pindah line/regu.

```sql
id UUID PRIMARY KEY
employee_id UUID REFERENCES employees(id)
line_id UUID REFERENCES production_lines(id)
team_id UUID REFERENCES teams(id)
start_date DATE NOT NULL
end_date DATE NULL
is_active BOOLEAN DEFAULT TRUE
created_at TIMESTAMP DEFAULT now()
updated_at TIMESTAMP DEFAULT now()
```

### Table: attendance_statuses

```sql
id UUID PRIMARY KEY
code TEXT UNIQUE NOT NULL -- HADIR, S, IJT, C, CH, CM, OFF, ALPHA
label TEXT NOT NULL -- Hadir, Sakit, Izin Tidak Dibayar, Cuti
category TEXT NOT NULL -- PRESENT, ABSENT, LEAVE, OFF
default_working_hours NUMERIC DEFAULT 0
requires_attachment BOOLEAN DEFAULT FALSE
requires_note BOOLEAN DEFAULT FALSE
counts_as_present BOOLEAN DEFAULT FALSE
is_active BOOLEAN DEFAULT TRUE
sort_order INT DEFAULT 0
created_at TIMESTAMP DEFAULT now()
updated_at TIMESTAMP DEFAULT now()
```

Seed awal:

```text
HADIR - Hadir - PRESENT - counts_as_present true
S - Sakit - ABSENT - requires_note false/optional
IJT - Izin Tidak Dibayar - ABSENT
C - Cuti Tahunan - LEAVE
CH - Cuti Haid - LEAVE
CM - Cuti Melahirkan - LEAVE
CN - Cuti Nikah - LEAVE
CD - Cuti Duka - LEAVE
CK - Cuti Khitan - LEAVE
OFF - Off - OFF
ALPHA - Alpha - ABSENT
```

### Table: allocation_types

```sql
id UUID PRIMARY KEY
code TEXT UNIQUE NOT NULL -- IN_LINE, CHECKER, FORKLIFT, RECODING, etc
label TEXT NOT NULL
group_name TEXT NOT NULL -- NORMAL, SUPPORT, OTHER, EXTERNAL
requires_target_line BOOLEAN DEFAULT FALSE
requires_note BOOLEAN DEFAULT FALSE
counts_as_inline BOOLEAN DEFAULT FALSE
counts_as_other_allocation BOOLEAN DEFAULT FALSE
is_active BOOLEAN DEFAULT TRUE
sort_order INT DEFAULT 0
created_at TIMESTAMP DEFAULT now()
updated_at TIMESTAMP DEFAULT now()
```

Seed awal:

```text
IN_LINE - In Line - NORMAL - counts_as_inline true
CHECKER - Checker - SUPPORT
FORKLIFT - Forklift - SUPPORT
RECODING - Recoding - OTHER
TEMPEL_STIKER - Tempel Stiker - OTHER
SORTIR_REWORK - Sortir / Rework - OTHER
CLEANING_SANITASI - Cleaning / Sanitasi - OTHER
STOCK_CREAM - Stock Cream - OTHER
BANTU_LINE_LAIN - Bantu Line Lain - EXTERNAL - requires_target_line true
KE_ADMIN - Ke Admin - OTHER
KE_HRD_UMUM - Ke HRD / Umum - OTHER
LAIN_LAIN - Lain-lain - OTHER - requires_note true
```

### Table: daily_attendance_headers

Satu header untuk satu tanggal + shift + regu + line.

```sql
id UUID PRIMARY KEY
attendance_date DATE NOT NULL
shift_id UUID REFERENCES shifts(id)
team_id UUID REFERENCES teams(id)
line_id UUID REFERENCES production_lines(id)
status TEXT DEFAULT 'DRAFT' -- DRAFT, SUBMITTED, LOCKED
created_by UUID REFERENCES users(id)
submitted_by UUID REFERENCES users(id)
submitted_at TIMESTAMP NULL
created_at TIMESTAMP DEFAULT now()
updated_at TIMESTAMP DEFAULT now()

UNIQUE(attendance_date, shift_id, team_id, line_id)
```

### Table: daily_attendance_details

Satu row per TK dalam header.

```sql
id UUID PRIMARY KEY
header_id UUID REFERENCES daily_attendance_headers(id) ON DELETE CASCADE
employee_id UUID REFERENCES employees(id)
home_line_id UUID REFERENCES production_lines(id)
employee_type TEXT NOT NULL -- HK, HL, HT snapshot
attendance_status_id UUID REFERENCES attendance_statuses(id)
working_hours NUMERIC DEFAULT 0
allocation_type_id UUID REFERENCES allocation_types(id)
target_line_id UUID REFERENCES production_lines(id)
note TEXT
is_exception BOOLEAN DEFAULT FALSE
created_at TIMESTAMP DEFAULT now()
updated_at TIMESTAMP DEFAULT now()

UNIQUE(header_id, employee_id)
```

### Table: attendance_audit_logs

```sql
id UUID PRIMARY KEY
header_id UUID REFERENCES daily_attendance_headers(id)
detail_id UUID REFERENCES daily_attendance_details(id)
changed_by UUID REFERENCES users(id)
change_type TEXT -- CREATE, UPDATE, SUBMIT, UNLOCK
old_value JSONB
new_value JSONB
created_at TIMESTAMP DEFAULT now()
```

---

## 6. UI/UX Requirement

Desain harus mobile-friendly dan desktop-friendly. Kashift kemungkinan bisa input dari laptop, tablet, atau HP.

Shift handover dan laporan produksi sebaiknya dibuat sederhana dan relevan karena laporan yang terlalu panjang membuat pengguna malas mengisi. Template digital juga membantu informasi shift lebih konsisten dan mudah dibagikan. ([Beekeeper][3])

### Page 1: Login

Fields:

```text
Email
Password
Login button
```

### Page 2: Dashboard

Cards:

```text
Hari ini:
- Total form draft
- Total form submitted
- Total TK hadir
- Total TK tidak hadir
- Total alokasi lain-lain
```

Filters:

```text
Date
Shift
Regu
Line
```

Main actions:

```text
[Input Absensi & MPP]
[Lihat Rekap]
[Export Excel]
```

### Page 3: Input Absensi Cepat

Header controls:

```text
Tanggal
Shift
Regu
Line
Button: Load / Generate Data
```

Setelah load, tampilkan summary sticky:

```text
Hadir: X
Tidak Hadir: X
HK Hadir: X
HL Hadir: X
HT Hadir: X
In Line: X
Alokasi Lain: X
Bantu Line Lain: X
```

Table columns:

```text
No
Nama TK
Tipe
Status
Kegiatan/Alokasi
Target Line
Keterangan
Action
```

Default row:

```text
Status = Hadir
Kegiatan = In Line
Target Line = line asal
Keterangan = empty
```

Action per row:

```text
Quick buttons:
[Hadir]
[Sakit]
[IJT]
[Cuti]
[Off]
[Pindah Line]
[Alokasi Lain]
```

Bulk actions:

```text
Select rows
Set Status
Set Kegiatan
Set Target Line
Set Note
Apply
```

Buttons bottom:

```text
[Simpan Draft]
[Submit]
[Export Preview]
```

### Progressive Disclosure Rules UI

Jangan tampilkan semua field sekaligus.

Jika status = HADIR:

```text
Show:
- kegiatan/alokasi
- target line
- keterangan optional
```

Jika status != HADIR:

```text
Hide/disable:
- kegiatan/alokasi
- target line

Show:
- keterangan
```

Jika allocation_type = BANTU_LINE_LAIN:

```text
Show target line required
```

Jika allocation_type = LAIN_LAIN:

```text
Show note required
```

Progressive disclosure penting untuk mencegah form panjang terasa berat. Prinsipnya: tampilkan hanya yang relevan pada tahap itu, lalu munculkan field lanjutan berdasarkan pilihan user. ([Nielsen Norman Group][4])

---

## 7. Main User Flow

### Flow Generate Form

```text
User opens Input page
User selects date, shift, regu, line
User clicks Load/Generate
System checks if header exists

If exists:
    Load existing draft/submitted data

If not exists:
    Create header
    Query active employees from employee_assignments
    Generate details:
        status = HADIR
        working_hours = shift.default_working_hours
        allocation = IN_LINE
        target_line = selected line
        is_exception = false
    Show table
```

### Flow Edit Row

```text
User changes status/allocation/note
System validates rules
System updates row locally
System sets is_exception = true if row differs from default:
    status != HADIR
    allocation != IN_LINE
    target_line != home_line
    note not empty
Summary recalculates immediately
```

### Flow Save Draft

```text
User clicks Simpan Draft
System validates minimally
System saves all row changes
Header status remains DRAFT
```

### Flow Submit

```text
User clicks Submit
System validates strictly:
    No missing status
    If status HADIR, allocation required
    If allocation requires target line, target line required
    If allocation requires note, note required
    If status requires note, note required
System saves
Header status = SUBMITTED
submitted_by = current user
submitted_at = now()
```

---

## 8. Rekap Logic

### Absensi Summary

Per header:

```text
total_tk = count(details)
total_hadir = count(status.counts_as_present = true)
total_tidak_hadir = total_tk - total_hadir
total_hk_hadir = count(employee_type = HK and present)
total_hl_hadir = count(employee_type = HL and present)
total_ht_hadir = count(employee_type = HT and present)
```

### MPP Summary

Group by:

```text
attendance_date
shift
regu
target_line
employee_type
allocation_type
```

Fields:

```text
line
shift
regu
mpp_total
hk_total
hl_total
ht_total
inline_total
other_allocation_total
notes
```

### Alokasi Lain-lain

Include details where:

```text
allocation_type.counts_as_other_allocation = true
OR allocation_type != IN_LINE
OR target_line_id != home_line_id
```

Output:

```text
Nama TK
Tipe
Line Asal
Target Line
Kegiatan
Keterangan
```

---

## 9. API Design

Gunakan REST API atau tRPC. Kalau Next.js, boleh pakai App Router server actions atau route handlers.

### Auth

```http
POST /api/auth/login
POST /api/auth/logout
GET  /api/auth/me
```

### Master Employees

```http
GET    /api/employees
POST   /api/employees
GET    /api/employees/:id
PATCH  /api/employees/:id
DELETE /api/employees/:id
```

### Master Lines

```http
GET    /api/lines
POST   /api/lines
PATCH  /api/lines/:id
```

### Master Teams

```http
GET    /api/teams
POST   /api/teams
PATCH  /api/teams/:id
```

### Master Shifts

```http
GET    /api/shifts
POST   /api/shifts
PATCH  /api/shifts/:id
```

### Attendance

```http
POST /api/attendance/generate
GET  /api/attendance/:headerId
PATCH /api/attendance/:headerId/details
POST /api/attendance/:headerId/save-draft
POST /api/attendance/:headerId/submit
POST /api/attendance/:headerId/unlock
```

Request generate:

```json
{
  "attendanceDate": "2026-05-05",
  "shiftId": "uuid",
  "teamId": "uuid",
  "lineId": "uuid"
}
```

Response generate:

```json
{
  "header": {},
  "details": [],
  "summary": {}
}
```

Update details request:

```json
{
  "details": [
    {
      "id": "uuid",
      "attendanceStatusId": "uuid",
      "workingHours": 7,
      "allocationTypeId": "uuid",
      "targetLineId": "uuid",
      "note": "string"
    }
  ]
}
```

### Reports

```http
GET /api/reports/daily-summary?date=2026-05-05
GET /api/reports/mpp?date=2026-05-05&shiftId=&teamId=&lineId=
GET /api/reports/attendance?date=2026-05-05&shiftId=&teamId=&lineId=
GET /api/reports/export-excel?date=2026-05-05&shiftId=&teamId=&lineId=
```

---

## 10. Frontend Components

Gunakan component structure:

```text
src/
  app/
    login/
    dashboard/
    attendance/
      page.tsx
    reports/
  components/
    layout/
      AppShell.tsx
      Sidebar.tsx
      Topbar.tsx
    attendance/
      AttendanceHeaderForm.tsx
      AttendanceSummaryCards.tsx
      AttendanceEditableTable.tsx
      AttendanceBulkActionBar.tsx
      AttendanceRowActionButtons.tsx
      SubmitConfirmationDialog.tsx
    masters/
      EmployeeForm.tsx
      LineForm.tsx
      TeamForm.tsx
      ShiftForm.tsx
    reports/
      DailySummaryTable.tsx
      MppSummaryTable.tsx
      ExportButton.tsx
  lib/
    db.ts
    auth.ts
    validations.ts
    attendance-rules.ts
    report-calculations.ts
```

---

## 11. Recommended Tech Stack

Use:

```text
Next.js
TypeScript
PostgreSQL
Prisma ORM
Tailwind CSS
shadcn/ui
React Hook Form
Zod
TanStack Table
xlsx library for export
```

Optional:

```text
Supabase Auth / NextAuth
Docker Compose for local PostgreSQL
```

---

## 12. Validation Rules

Gunakan Zod schema untuk validasi.

### Detail Row Validation

Pseudo logic:

```ts
if status.category === "PRESENT":
    allocationTypeId required
    targetLineId required
    workingHours > 0

if status.category !== "PRESENT":
    allocationTypeId must be null
    targetLineId must be null
    workingHours = 0

if allocation.requiresTargetLine:
    targetLineId required

if allocation.requiresNote:
    note required

if status.requiresNote:
    note required
```

---

## 13. Calculation Functions

Implement pure functions.

### `calculateAttendanceSummary(details)`

Return:

```ts
{
  totalTk: number
  totalHadir: number
  totalTidakHadir: number
  totalHkHadir: number
  totalHlHadir: number
  totalHtHadir: number
  totalInLine: number
  totalAlokasiLain: number
  totalBantuLineLain: number
}
```

### `isExceptionRow(detail)`

Return true if:

```ts
status.code !== "HADIR"
allocation.code !== "IN_LINE"
targetLineId !== homeLineId
note not empty
workingHours differs from shift default
```

### `calculateMppSummary(details)`

Group present employees by:

```ts
targetLine
employeeType
allocationType
```

---

## 14. Export Excel Requirement

MVP export cukup 2 sheet:

### Sheet 1: Absensi Detail

Columns:

```text
Tanggal
Shift
Regu
Line Asal
Employee No
Nama
Tipe
Status
Jam
Kegiatan
Target Line
Keterangan
```

### Sheet 2: Rekap MPP

Columns:

```text
Tanggal
Shift
Regu
Line
Total MPP
HK
HL
HT
In Line
Alokasi Lain
Keterangan
```

### Sheet 3: Alokasi Lain-lain

Columns:

```text
Tanggal
Shift
Regu
Nama
Tipe
Line Asal
Target Line
Kegiatan
Keterangan
```

---

## 15. Seed Data Awal

Create seed script:

```text
Lines:
L09, L17, L18, L19, L20, L21, L22, L23, L24

Teams:
RG1, RG2, RG3

Shifts:
SHIFT_1, SHIFT_2, SHIFT_3

Attendance statuses:
HADIR, S, IJT, C, CH, CM, CN, CD, CK, OFF, ALPHA

Allocation types:
IN_LINE, CHECKER, FORKLIFT, RECODING, TEMPEL_STIKER,
SORTIR_REWORK, CLEANING_SANITASI, STOCK_CREAM,
BANTU_LINE_LAIN, KE_ADMIN, KE_HRD_UMUM, LAIN_LAIN
```

---

## 16. Acceptance Criteria

### Generate Form

* User bisa pilih tanggal, shift, regu, line.
* Saat klik generate, sistem membuat form jika belum ada.
* Semua TK aktif sesuai assignment muncul.
* Semua row default Hadir + In Line + target line asal.
* Summary langsung muncul.

### Edit Exception

* User bisa ubah status TK menjadi sakit/izin/cuti/off.
* Jika status tidak hadir, kegiatan dan target line otomatis kosong.
* User bisa ubah kegiatan menjadi recoding/checker/forklift/dll.
* Jika pilih bantu line lain, target line wajib.
* Jika pilih lain-lain, keterangan wajib.

### Bulk Action

* User bisa pilih beberapa row.
* User bisa set status massal.
* User bisa set kegiatan massal.
* User bisa set target line massal.
* Summary berubah realtime.

### Save Draft

* User bisa simpan draft kapan saja.
* Draft bisa dibuka kembali.
* Data tidak hilang.

### Submit

* Submit gagal jika validasi belum lengkap.
* Submit berhasil jika semua rule terpenuhi.
* Setelah submit, status header menjadi SUBMITTED.
* Data submitted tidak bisa diedit oleh kashift kecuali admin unlock.

### Report

* Dashboard menampilkan total hadir, tidak hadir, HK, HL, HT, in line, dan alokasi lain-lain.
* Report bisa difilter tanggal, shift, regu, line.
* Export Excel menghasilkan sheet detail absensi, rekap MPP, dan alokasi lain-lain.

---

## 17. UI Copywriting

Gunakan bahasa sederhana.

Jangan pakai:

```text
Allocation Type
Attendance Status
Target Production Line
```

Gunakan:

```text
Kegiatan
Status
Line Tujuan
```

Button:

```text
Generate Data TK
Set Semua Hadir
Simpan Draft
Submit Laporan
Export Excel
```

Warning:

```text
Beberapa data belum lengkap.
Mohon lengkapi target line untuk TK yang bantu line lain.
Mohon isi keterangan untuk kategori Lain-lain.
```

Success:

```text
Draft berhasil disimpan.
Laporan berhasil disubmit.
```

---

## 18. Design Philosophy

Jangan membuat aplikasi seperti Excel online.

Aplikasi harus:

```text
1. Cepat untuk kondisi normal
2. Mudah untuk exception
3. Otomatis menghitung rekap
4. Tidak memaksa kashift input dua kali
5. Tetap bisa export ke format yang familiar
```

Prinsip UX:

```text
Default first, edit exception.
Show summary instantly.
Hide advanced fields until needed.
Reduce typing.
Prefer dropdown and bulk action.
Keep table dense but readable.
```

Dalam konteks shift handover/manufacturing reporting, template digital sebaiknya menangkap informasi penting seperti orang kunci, pekerjaan, hambatan, action item, dan catatan prioritas tanpa membuat pengisian terlalu panjang. ([Beekeeper][3])

---

## 19. Suggested Development Phases

### Phase 1: Foundation

Build:

```text
Project setup
Auth
Database schema
Prisma migration
Seed data
Basic layout
```

### Phase 2: Master Data

Build:

```text
Employee CRUD
Line CRUD
Team CRUD
Shift CRUD
Employee assignment CRUD
Attendance status seed/view
Allocation type seed/view
```

### Phase 3: Core Form

Build:

```text
Generate attendance header
Generate default details
Editable attendance table
Row validation
Summary calculation
Save draft
Submit
```

### Phase 4: Bulk & UX

Build:

```text
Bulk select
Bulk status update
Bulk allocation update
Search employee
Filter HK/HL/HT
Filter exception only
Sticky summary cards
```

### Phase 5: Reports

Build:

```text
Daily summary
MPP summary
Alokasi lain-lain detail
Export Excel
```

### Phase 6: Polish

Build:

```text
Audit log
Role permissions
Submitted lock
Admin unlock
Error handling
Loading states
Empty states
Responsive layout
```

---

## 20. Prompt for Coding Agent

Copy-paste bagian ini ke coding agent:

```text
You are building a production manpower attendance web app for a wafer manufacturing factory.

The app name is "Absensi Cepat & MPP TK Produksi".

Main goal:
Build a web app where a shift supervisor (kashift) can input daily worker attendance and manpower allocation in one flow. The system must use exception-based input: after selecting date, shift, team/regu, and line, the app auto-loads all active workers assigned to that line/regu and defaults every worker to:
- status = HADIR
- working_hours = shift default hours
- allocation = IN_LINE
- target_line = home line

The kashift should only edit exceptions:
- absent workers
- sick/izin/cuti/off
- workers moved to another line
- checker/forklift/recoding/cleaning/support/admin/HRD/general allocation
- other special allocation

One input must produce:
1. Attendance detail
2. MPP summary
3. HK/HL/HT summary
4. Other allocation summary
5. Excel export

Tech stack:
- Next.js
- TypeScript
- PostgreSQL
- Prisma
- Tailwind CSS
- shadcn/ui
- React Hook Form
- Zod
- TanStack Table
- xlsx export

Implement the database schema:
- users
- production_lines
- teams
- shifts
- employees
- employee_assignments
- attendance_statuses
- allocation_types
- daily_attendance_headers
- daily_attendance_details
- attendance_audit_logs

Implement seed data:
Lines: L09, L17, L18, L19, L20, L21, L22, L23, L24
Teams: RG1, RG2, RG3
Shifts: SHIFT_1, SHIFT_2, SHIFT_3
Attendance statuses: HADIR, S, IJT, C, CH, CM, CN, CD, CK, OFF, ALPHA
Allocation types: IN_LINE, CHECKER, FORKLIFT, RECODING, TEMPEL_STIKER, SORTIR_REWORK, CLEANING_SANITASI, STOCK_CREAM, BANTU_LINE_LAIN, KE_ADMIN, KE_HRD_UMUM, LAIN_LAIN

Core pages:
1. Login
2. Dashboard
3. Master Employees
4. Master Assignments
5. Input Absensi & MPP
6. Reports
7. Export Excel

Input page behavior:
- User selects date, shift, regu, line
- Click Generate Data TK
- If header exists, load it
- If not exists, create header and generate default detail rows from active assignments
- Show editable table:
  No, Nama TK, Tipe, Status, Kegiatan, Target Line, Keterangan, Action
- Show sticky summary cards:
  Hadir, Tidak Hadir, HK Hadir, HL Hadir, HT Hadir, In Line, Alokasi Lain, Bantu Line Lain
- Summary updates instantly when rows are edited
- Provide bulk action:
  select rows, set status, set activity, set target line, set note

Validation:
- If status is HADIR/PRESENT:
  allocation_type is required
  target_line is required
  working_hours > 0
- If status is not present:
  allocation_type must be null
  target_line must be null
  working_hours = 0
- If allocation_type requires target line:
  target_line is required
- If allocation_type requires note:
  note is required
- If status requires note:
  note is required

Save draft:
- Saves current data
- Header status remains DRAFT

Submit:
- Strict validation
- Header status becomes SUBMITTED
- submitted_by and submitted_at are filled
- Submitted data cannot be edited by kashift unless admin unlocks it

Reports:
- Daily attendance detail
- MPP summary grouped by date, shift, regu, target_line, employee_type, allocation_type
- Other allocation detail
- Excel export with 3 sheets:
  1. Absensi Detail
  2. Rekap MPP
  3. Alokasi Lain-lain

UX principles:
- Do not build an Excel clone
- Default everything to normal
- Kashift edits only exceptions
- Reduce typing
- Use dropdowns and bulk actions
- Hide advanced fields unless needed
- Keep the UI fast and simple
- Use Indonesian labels
```

---

## 21. Ringkasan untuk Kamu Kirim ke Atasan

Versi pendeknya:

> Sistem ini dirancang agar kashift tidak perlu mengisi absensi dan MPP secara terpisah. Data TK akan otomatis muncul berdasarkan tanggal, shift, regu, dan line. Secara default semua TK dianggap hadir dan bekerja di line asal, sehingga kashift hanya perlu mengubah data yang berbeda seperti sakit, izin, cuti, pindah line, recoding, forklift, checker, atau alokasi lain-lain. Dari satu kali input, sistem otomatis menghasilkan absensi manual, rekap MPP, rekap HK/HL/HT, dan laporan alokasi manpower.

Inti engineering-nya: **jangan bangun form, bangun mesin pengurang input**. Kashift cuma menandai anomali, sistem yang mengurus aritmatika dan rekapnya.

[1]: https://www.nngroup.com/articles/progressive-disclosure/?utm_source=chatgpt.com "Progressive Disclosure"
[2]: https://www.icronwfm.com/resources/blogs/exception-management-shift-based-operations?utm_source=chatgpt.com "Exception Management for Shift-Based Operations"
[3]: https://www.beekeeper.io/blog/shift-handover-templates/?utm_source=chatgpt.com "Improve Shift Handover: Templates, Tips and Best Practices"
[4]: https://www.nngroup.com/articles/4-principles-reduce-cognitive-load/?utm_source=chatgpt.com "4 Principles to Reduce Cognitive Load in Forms"
