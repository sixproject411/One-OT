import path from "node:path"

import ExcelJS from "exceljs"
import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  Timestamp,
  writeBatch,
  type Firestore,
} from "firebase/firestore"

export const APAR_PROJECT_ID = "apar-management"
export const AUGUST_APAR_WORKBOOK_PATH = path.join(
  process.cwd(),
  "features",
  "apar-management",
  "public",
  "F.425.IC CO Rekap Pemeriksaan APAR BULAN Agustus  2026.xlsx"
)

const AUGUST_AREAS = [
  "ballmill atm",
  "gudang belakang",
  "kantor qc",
  "area teknik",
  "area luar",
  "line 21 24",
  "line 19 20",
  "line 09 dan 18",
] as const

const SEED_NOTES = "Impor Agustus 2026 - lengkapi data"

export type AparAugustSeedActor = { uid: string; name: string; email: string }

export type AparAugustSeedAsset = {
  locationId: string
  type: "CO2" | "Powder"
  capacity: number
  brand: string
  serialNumber: string
  currentArea: string
  currentLocation: string
  emptyWeightKg: number | null
  expiryDate: Date
  notes: string
}

export type AparAugustSeedPlan = {
  areas: readonly string[]
  assets: AparAugustSeedAsset[]
}

export const APAR_SERIAL_PREFIX: Record<AparAugustSeedAsset["type"] | "Fireball", string> = {
  CO2: "WFPDN-CO",
  Powder: "WFPDN-PW",
  Fireball: "WFPDN-FB",
}

export function buildAparSerialNumber(type: keyof typeof APAR_SERIAL_PREFIX, locationId: string): string {
  const tail = locationId.trim().split(".").pop() ?? ""
  return `${APAR_SERIAL_PREFIX[type]}-${tail.padStart(3, "0")}`
}

export function needsSerialMigration(serialNumber: unknown): boolean {
  return serialNumber === "-" || serialNumber === "" || serialNumber == null
}

export type AparAugustSeedResult = {
  areaConfigsCreated: number
  areaConfigsSkipped: number
  assetsCreated: number
  assetsSkipped: number
}

function cellText(value: ExcelJS.CellValue): string {
  if (typeof value === "string" || typeof value === "number") return String(value).trim()
  return ""
}

function cellDate(value: ExcelJS.CellValue, address: string): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value
  if (typeof value === "string") {
    const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value.trim())
    if (match) {
      const [, day, month, year] = match
      const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
      if (!Number.isNaN(date.getTime())) return date
    }
  }
  throw new Error(`Tanggal expired tidak valid di ${address}`)
}

function normalizeType(rawType: string): "CO2" | "Powder" {
  const normalized = rawType.trim().toUpperCase()
  if (normalized === "CO2" || normalized === "C02") return "CO2"
  if (normalized === "POWDER") return "Powder"
  throw new Error(`Jenis APAR tidak dikenal: ${rawType}`)
}

function emptyWeightKg(type: "CO2" | "Powder", capacity: number): number | null {
  if (type === "Powder" && capacity === 4.5) return 2.3
  if (type === "CO2" && capacity === 3.2) return 6.3
  return null
}

export async function loadAparAugustSeedPlan(filePath = AUGUST_APAR_WORKBOOK_PATH): Promise<AparAugustSeedPlan> {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.readFile(filePath)

  const assets: AparAugustSeedAsset[] = []
  for (const area of AUGUST_AREAS) {
    const sheet = workbook.getWorksheet(area)
    if (!sheet) throw new Error(`Sheet APAR Agustus tidak ditemukan: ${area}`)

    for (let row = 9; row <= 27; row += 1) {
      const locationId = cellText(sheet.getCell(row, 4).value)
      if (!locationId) continue

      const type = normalizeType(cellText(sheet.getCell(row, 6).value))
      const capacity = Number(cellText(sheet.getCell(row, 8).value))
      if (!Number.isFinite(capacity) || capacity <= 0) throw new Error(`Kapasitas APAR tidak valid di ${sheet.name}!H${row}`)

      const emptyWeight = emptyWeightKg(type, capacity)
      assets.push({
        locationId,
        type,
        capacity,
        brand: "General",
        serialNumber: "",
        currentArea: area,
        currentLocation: cellText(sheet.getCell(row, 5).value),
        emptyWeightKg: emptyWeight,
        expiryDate: cellDate(sheet.getCell(row, 16).value, `${sheet.name}!P${row}`),
        notes: emptyWeight === null ? `${SEED_NOTES}; cek kapasitas dan berat kosong` : SEED_NOTES,
      })
    }
  }

  for (const asset of assets) asset.serialNumber = buildAparSerialNumber(asset.type, asset.locationId)

  return { areas: AUGUST_AREAS, assets }
}

export async function seedAparAugust(db: Firestore, plan: AparAugustSeedPlan, actor: AparAugustSeedActor): Promise<AparAugustSeedResult> {
  const areaRefs = plan.areas.map((area) => doc(db, "projects", APAR_PROJECT_ID, "areaConfigs", area))
  const assetRefs = plan.assets.map((asset) => doc(db, "projects", APAR_PROJECT_ID, "assets", asset.serialNumber))
  const [areaSnapshots, assetSnapshots] = await Promise.all([
    Promise.all(areaRefs.map((ref) => getDoc(ref))),
    Promise.all(assetRefs.map((ref) => getDoc(ref))),
  ])

  const batch = writeBatch(db)
  let areaConfigsCreated = 0
  let areaConfigsSkipped = 0
  let assetsCreated = 0
  let assetsSkipped = 0

  plan.areas.forEach((area, index) => {
    if (areaSnapshots[index].exists()) {
      areaConfigsSkipped += 1
      return
    }
    areaConfigsCreated += 1
    batch.set(areaRefs[index], {
      area,
      intervalDays: 30,
      effectiveFrom: Timestamp.now(),
      active: true,
      notes: "Impor Agustus 2026",
      createdAt: serverTimestamp(),
      createdBy: actor.uid,
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    })
  })

  plan.assets.forEach((asset, index) => {
    if (assetSnapshots[index].exists()) {
      assetsSkipped += 1
      return
    }
    assetsCreated += 1
    const assetRef = assetRefs[index]
    batch.set(assetRef, {
      ...asset,
      assetStatus: "active",
      expiryDate: Timestamp.fromDate(asset.expiryDate),
      legacyId: "",
      lastActivityAt: serverTimestamp(),
      lastInspectionAt: null,
      lastResult: null,
      nextDueAt: null,
      complianceStatus: "unknown",
      openFindingCount: 0,
      createdAt: serverTimestamp(),
      createdBy: actor.uid,
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    })
    batch.set(doc(collection(db, "projects", APAR_PROJECT_ID, "events")), {
      serialNumber: asset.serialNumber,
      type: "asset_created",
      actor,
      area: asset.currentArea,
      location: asset.currentLocation,
      locationId: asset.locationId,
      createdAt: serverTimestamp(),
    })
  })

  await batch.commit()
  return { areaConfigsCreated, areaConfigsSkipped, assetsCreated, assetsSkipped }
}
