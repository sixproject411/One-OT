import { randomUUID } from "crypto"
import { request } from "http"

import { sanitizeMonthKey } from "@/features/production-flow/data/shared/month-key-utils"

interface CliOptions {
  mode: string
  month: string
  action: string
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { mode: "", month: "", action: "" }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === "--mode") options.mode = argv[++index] ?? ""
    else if (arg === "--month") options.month = argv[++index] ?? ""
    else if (arg === "--action") options.action = argv[++index] ?? ""
  }
  return options
}

async function requireEmulatorMode(mode: string) {
  if (mode !== "emulator") {
    throw new Error("Harness only supports --mode emulator")
  }
  process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080"
  await probeEmulatorReachability(process.env.FIRESTORE_EMULATOR_HOST)
}

function probeEmulatorReachability(host: string): Promise<void> {
  const [hostname, portText] = host.split(":")
  const port = Number(portText ?? "8080")
  return new Promise((resolve, reject) => {
    const req = request(
      {
        hostname: hostname || "127.0.0.1",
        port: Number.isFinite(port) ? port : 8080,
        path: "/",
        method: "GET",
        timeout: 1500,
      },
      (res) => {
        res.resume()
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 500) {
          resolve()
          return
        }
        reject(new Error(`Firestore emulator at ${host} returned HTTP ${res.statusCode ?? "unknown"}`))
      },
    )

    req.on("timeout", () => {
      req.destroy(new Error(`Firestore emulator at ${host} did not respond`))
    })

    req.on("error", (error) => {
      reject(new Error(`Firestore emulator not reachable at ${host}: ${error instanceof Error ? error.message : String(error)}`))
    })

    req.end()
  })
}

function buildPayload(dataset: "rencana" | "real", monthKey: string, version: number) {
  const label = dataset === "rencana" ? "MPP Rencana" : "MPP Real"
  return {
    aoa: [
      [label, "meta", version],
      ["LINE 09", "ITEM-A", monthKey, version],
      ["LINE 20", "ITEM-B", monthKey, version + 1],
    ],
    metadata: {
      fileName: `${label}.xlsx`,
      presetId: "mpp",
      monthKey,
      sheetName: `MPP ${monthKey}`,
      rowCount: 3,
      colCount: 4,
    },
    savedBy: {
      uid: "harness",
      fullName: "Harness",
    },
  }
}

async function runSaveLoad(monthKey: string) {
  const { getMppRencanaByMonth, listMppRencanaMonthKeys, saveMppRencanaByMonth } = await import("@/features/production-flow/data/mpp/mpp-rencana-firestore")
  const { getMppRealByMonth, listMppRealMonthKeys, saveMppRealByMonth } = await import("@/features/production-flow/data/mpp/mpp-real-firestore")
  const projectId = `mpp-firestore-${randomUUID()}`
  const rencana = buildPayload("rencana", monthKey, 1)
  const real = buildPayload("real", monthKey, 2)

  const saveResults = [
    await saveMppRencanaByMonth(projectId, monthKey, rencana),
    await saveMppRealByMonth(projectId, monthKey, real),
  ]

  const loaded = [
    await getMppRencanaByMonth(projectId, monthKey),
    await getMppRealByMonth(projectId, monthKey),
  ]

  const monthKeys = [await listMppRencanaMonthKeys(projectId), await listMppRealMonthKeys(projectId)]
  console.log(`project=${projectId}`)
  console.log(`month=${monthKey}`)
  console.log(`save=rencana error=${saveResults[0].error ?? "null"}`)
  console.log(`save=real error=${saveResults[1].error ?? "null"}`)
  console.log(`load=rencana rows=${loaded[0]?.metadata.rowCount ?? 0}`)
  console.log(`load=real rows=${loaded[1]?.metadata.rowCount ?? 0}`)
  console.log(`keys=rencana ${monthKeys[0].join(",")}`)
  console.log(`keys=real ${monthKeys[1].join(",")}`)
}

async function runOverwriteCheck(monthKey: string) {
  const { getMppRencanaByMonth, saveMppRencanaByMonth } = await import("@/features/production-flow/data/mpp/mpp-rencana-firestore")
  const { getMppRealByMonth, saveMppRealByMonth } = await import("@/features/production-flow/data/mpp/mpp-real-firestore")
  const projectId = `mpp-firestore-${randomUUID()}`
  await saveMppRencanaByMonth(projectId, monthKey, buildPayload("rencana", monthKey, 1))
  await saveMppRencanaByMonth(projectId, monthKey, buildPayload("rencana", monthKey, 99))
  await saveMppRealByMonth(projectId, monthKey, buildPayload("real", monthKey, 2))
  await saveMppRealByMonth(projectId, monthKey, buildPayload("real", monthKey, 77))

  const [rencana, real] = [await getMppRencanaByMonth(projectId, monthKey), await getMppRealByMonth(projectId, monthKey)]
  console.log(`project=${projectId}`)
  console.log(`month=${monthKey}`)
  console.log(`overwrite=rencana rowCount=${rencana?.metadata.rowCount ?? 0} first=${rencana?.aoa[0]?.[2] ?? ""}`)
  console.log(`overwrite=real rowCount=${real?.metadata.rowCount ?? 0} first=${real?.aoa[0]?.[2] ?? ""}`)
}

async function main() {
  process.env.NEXT_PUBLIC_FIREBASE_API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "demo-api-key"
  process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "demo.firebaseapp.com"
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "demo-project"
  process.env.NEXT_PUBLIC_FIREBASE_APP_ID = process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "demo-app-id"
  const options = parseArgs(process.argv.slice(2))
  await requireEmulatorMode(options.mode)
  const monthKey = sanitizeMonthKey(options.month)
  if (!monthKey) {
    throw new Error("--month must be YYYY-MM")
  }

  if (options.action === "save-load") {
    await runSaveLoad(monthKey)
    return
  }

  if (options.action === "overwrite-check") {
    await runOverwriteCheck(monthKey)
    return
  }

  throw new Error("Unsupported --action")
}

main().catch((error) => {
  console.log(`FAIL ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
})
