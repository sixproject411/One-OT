import { getApp, getApps, initializeApp } from "firebase/app"
import { get, getDatabase, ref, remove, set, update } from "firebase/database"
import { config as loadEnv } from "dotenv"

type SimulatorOptions = {
  deviceId: string
  meterFamily: string
<<<<<<< HEAD
  powerKw: number
=======
  powerWatts: number
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
  intervalMs: number
  once: boolean
  remove: boolean
  dryRun: boolean
}

type PowerTelemetry = {
  voltage: number
  current: number
  power: number
  energy: number
  frequency: number
  powerFactor: number
  timestamp: number
<<<<<<< HEAD
  quality: "good"
  error: ""
=======
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
}

const METER_FAMILIES = ["UNKNOWN", "PM51XX", "PM53XX", "PM55XX"] as const

const DEFAULT_OPTIONS: SimulatorOptions = {
  deviceId: "UPA-PWR-001",
  meterFamily: "PM53XX",
<<<<<<< HEAD
  powerKw: 1.5,
=======
  powerWatts: 1500,
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
  intervalMs: 10_000,
  once: false,
  remove: false,
  dryRun: false,
}

function parsePositiveNumber(value: string, label: string): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) throw new Error(`${label} harus berupa angka positif`)
  return parsed
}

export function parseSimulatorOptions(args: string[]): SimulatorOptions {
  const options = { ...DEFAULT_OPTIONS }

  for (const arg of args) {
    if (arg === "--once") options.once = true
    else if (arg === "--remove") options.remove = true
    else if (arg === "--dry-run") options.dryRun = true
    else if (arg.startsWith("--device=")) options.deviceId = arg.slice("--device=".length).trim()
    else if (arg.startsWith("--family=")) {
      const family = arg.slice("--family=".length).trim().toUpperCase()
      if (!(METER_FAMILIES as readonly string[]).includes(family)) throw new Error(`Family harus salah satu: ${METER_FAMILIES.join(", ")}`)
      options.meterFamily = family
    }
<<<<<<< HEAD
    else if (arg.startsWith("--power=")) options.powerKw = parsePositiveNumber(arg.slice("--power=".length), "Power")
=======
    else if (arg.startsWith("--power=")) options.powerWatts = parsePositiveNumber(arg.slice("--power=".length), "Power")
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
    else if (arg.startsWith("--interval=")) options.intervalMs = parsePositiveNumber(arg.slice("--interval=".length), "Interval") * 1000
    else throw new Error(`Argumen tidak dikenal: ${arg}`)
  }

  if (!options.deviceId) throw new Error("Device ID wajib diisi")
  return options
}

export function buildTelemetry(
  previousEnergy: number,
<<<<<<< HEAD
  powerKw: number,
=======
  powerWatts: number,
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
  intervalMs: number,
  timestamp: number,
  random: () => number = Math.random
): PowerTelemetry {
<<<<<<< HEAD
  const power = Number((powerKw * (0.9 + random() * 0.2)).toFixed(2))
=======
  const power = Number((powerWatts * (0.9 + random() * 0.2)).toFixed(2))
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
  const voltage = Number((220 + (random() - 0.5) * 6).toFixed(2))

  return {
    voltage,
<<<<<<< HEAD
    current: Number(((power * 1000) / voltage).toFixed(3)),
    power,
    energy: previousEnergy + power * (intervalMs / 3_600_000),
    frequency: Number((50 + (random() - 0.5) * 0.1).toFixed(2)),
    powerFactor: Number((0.92 + random() * 0.06).toFixed(3)),
    timestamp,
    quality: "good",
    error: "",
=======
    current: Number((power / voltage).toFixed(3)),
    power,
    energy: previousEnergy + (power / 1000) * (intervalMs / 3_600_000),
    frequency: Number((50 + (random() - 0.5) * 0.1).toFixed(2)),
    powerFactor: Number((0.92 + random() * 0.06).toFixed(3)),
    timestamp,
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
  }
}

export function isSimulatorReported(reported: unknown): boolean {
  return Boolean(reported && typeof reported === "object" && (reported as { firmware?: unknown }).firmware === "sim-1.0")
}

function loadEnvironment() {
  loadEnv({ path: ".env" })
  loadEnv({ path: ".env.local", override: false })

  const firebaseConfig = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  }

  if (!firebaseConfig.databaseURL || !firebaseConfig.projectId) {
    throw new Error("NEXT_PUBLIC_FIREBASE_DATABASE_URL dan NEXT_PUBLIC_FIREBASE_PROJECT_ID wajib tersedia")
  }

  return firebaseConfig
}

async function run(options: SimulatorOptions) {
  const devicePath = `projects/power-monitoring/devices/${options.deviceId}`
  if (options.dryRun) {
    console.log(JSON.stringify({ devicePath, options }, null, 2))
    return
  }

  const app = getApps().length === 0 ? initializeApp(loadEnvironment()) : getApp()
  const database = getDatabase(app)
  const deviceRef = ref(database, devicePath)

  if (options.remove) {
    const reportedSnapshot = await get(ref(database, `${devicePath}/reported`))
    if (!isSimulatorReported(reportedSnapshot.val())) {
      throw new Error("Menolak hapus: perangkat bukan simulator sim-1.0")
    }
    await remove(deviceRef)
    console.log(`Simulator device dihapus: ${options.deviceId}`)
    return
  }

  await set(ref(database, `${devicePath}/reported`), {
    meterFamily: options.meterFamily,
    capabilities: ["voltage", "current", "power", "energy", "frequency", "powerFactor"],
    firmware: "sim-1.0",
  })

  let energy = 0
  const writeLatest = async () => {
<<<<<<< HEAD
    const telemetry = buildTelemetry(energy, options.powerKw, options.intervalMs, Date.now())
    energy = telemetry.energy
    await update(deviceRef, { latest: telemetry })
    console.log(`${options.deviceId} ${telemetry.power} kW ${telemetry.energy.toFixed(4)} kWh`)
=======
    const telemetry = buildTelemetry(energy, options.powerWatts, options.intervalMs, Date.now())
    energy = telemetry.energy
    await update(deviceRef, { latest: telemetry })
    console.log(`${options.deviceId} ${telemetry.power} W ${telemetry.energy.toFixed(4)} kWh`)
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
  }

  await writeLatest()
  if (options.once) return

  console.log(`Simulator aktif. Hentikan dengan Ctrl+C; dashboard Offline setelah 60 detik.`)
<<<<<<< HEAD
  let interval: NodeJS.Timeout
  const scheduleNextWrite = () => {
    interval = setTimeout(() => void writeLatest().then(scheduleNextWrite).catch(fail), options.intervalMs)
  }
  scheduleNextWrite()
  const stop = () => {
    clearTimeout(interval)
=======
  const interval = setInterval(() => void writeLatest().catch(fail), options.intervalMs)
  const stop = () => {
    clearInterval(interval)
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
    console.log("Simulator berhenti. Tidak ada data RTDB yang dihapus.")
    process.exit(0)
  }
  process.once("SIGINT", stop)
  process.once("SIGTERM", stop)
}

function fail(error: unknown): never {
  console.error("Simulator gagal:", error)
  process.exit(1)
}

if (process.argv[1]?.endsWith("simulate-power-device.ts")) {
  run(parseSimulatorOptions(process.argv.slice(2))).catch(fail)
}
