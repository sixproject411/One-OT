import { getApp, getApps, initializeApp } from "firebase/app"
import { collection, doc, getFirestore, Timestamp, writeBatch, type DocumentData } from "firebase/firestore"
import { config as loadEnv } from "dotenv"

import { getHistoryIntervalKey } from "@/features/power-monitoring/lib/history"
import type { PowerHistoryReading } from "@/features/power-monitoring/model/history-types"

export type HistorySeedOptions = {
  deviceId: string
  date: string
  hours: number
  write: boolean
}

export type HistoryFixture = {
  id: string
  data: Omit<PowerHistoryReading, "id">
}

function parsePositiveInteger(value: string, label: string): number {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed <= 0) throw new Error(`${label} harus berupa bilangan bulat positif`)
  return parsed
}

function validateDate(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Date harus berformat YYYY-MM-DD")
  const date = new Date(`${value}T00:00:00.000Z`)
  if (date.toISOString().slice(0, 10) !== value) throw new Error("Date tidak valid")
  return value
}

export function parseHistorySeedOptions(args: string[]): HistorySeedOptions {
  const options: HistorySeedOptions = {
    deviceId: "UPA-PWR-001",
    date: new Date().toISOString().slice(0, 10),
    hours: 24,
    write: false,
  }

  for (const arg of args) {
    if (arg === "--") continue
    if (arg === "--write") options.write = true
    else if (arg.startsWith("--device=")) options.deviceId = arg.slice("--device=".length).trim()
    else if (arg.startsWith("--date=")) options.date = validateDate(arg.slice("--date=".length).trim())
    else if (arg.startsWith("--hours=")) options.hours = parsePositiveInteger(arg.slice("--hours=".length), "Hours")
    else throw new Error(`Argumen tidak dikenal: ${arg}`)
  }

  if (!options.deviceId) throw new Error("Device ID wajib diisi")
  if (options.hours > 24) throw new Error("Hours maksimal 24 untuk seed harian")
  return options
}

export function buildHistoryFixtures(options: HistorySeedOptions): HistoryFixture[] {
  const start = new Date(`${options.date}T00:00:00.000Z`)
  const count = options.hours * 4
  let energy = 128000

  return Array.from({ length: count }, (_, index) => {
    const date = new Date(start.getTime() + index * 15 * 60 * 1000)
    const activePowerKw = Number((78.4 + index * 0.25).toFixed(2))
    energy = Number((energy + activePowerKw * 0.25).toFixed(4))
    return {
      id: getHistoryIntervalKey(date),
      data: {
        timestamp: Timestamp.fromDate(date),
        energyKwhDelivered: energy,
        activePowerKw,
        voltageAvg: 229.77,
        currentAvg: 122.67,
        powerFactor: 0.96,
        frequencyHz: 50.02,
        voltageThd: 2.1,
        currentThd: 8.4,
        voltageUnbalance: 0.7,
        currentUnbalance: 2.3,
      },
    }
  })
}

function loadEnvironment() {
  loadEnv({ path: ".env" })
  loadEnv({ path: ".env.local", override: false })
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  if (!projectId) throw new Error("NEXT_PUBLIC_FIREBASE_PROJECT_ID wajib tersedia")
  return {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  }
}

function fixtureData(data: Omit<PowerHistoryReading, "id">): DocumentData {
  return data
}

async function writeFixtures(options: HistorySeedOptions, fixtures: HistoryFixture[]): Promise<void> {
  loadEnvironment()
  const app = getApps().length === 0 ? initializeApp(loadEnvironment()) : getApp()
  const firestore = getFirestore(app)
  const historyCollection = collection(firestore, "projects", "power-monitoring", "devices", options.deviceId, "history")

  for (let index = 0; index < fixtures.length; index += 450) {
    const batch = writeBatch(firestore)
    fixtures.slice(index, index + 450).forEach((fixture) => {
      batch.set(doc(historyCollection, getHistoryIntervalKey(fixture.data.timestamp.toDate())), fixtureData(fixture.data), { merge: true })
    })
    await batch.commit()
  }
}

async function run(options: HistorySeedOptions): Promise<void> {
  const fixtures = buildHistoryFixtures(options)
  console.log(JSON.stringify({ deviceId: options.deviceId, date: options.date, hours: options.hours, count: fixtures.length, write: options.write }, null, 2))
  if (!options.write) {
    console.log("Dry run. Tambahkan --write untuk menulis history.")
    return
  }
  await writeFixtures(options, fixtures)
  console.log(`Seed history selesai: ${fixtures.length} dokumen`)
}

function fail(error: unknown): never {
  console.error("Seed history gagal:", error)
  process.exit(1)
}

if (process.argv[1]?.endsWith("seed-power-history.ts")) {
  run(parseHistorySeedOptions(process.argv.slice(2))).catch(fail)
}
