import type { Firestore, QueryDocumentSnapshot } from "firebase-admin/firestore"

const POWER_HISTORY_PATH_PATTERN = /^projects\/power-monitoring\/devices\/[^/]+\/history\/[^/]+$/
const FACTORY_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const DELETE_BATCH_SIZE = 450

function isFactoryDate(value: unknown): value is string {
  if (typeof value !== "string") return false

  const match = FACTORY_DATE_PATTERN.exec(value)
  if (!match) return false

  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  return (
    date.getUTCFullYear() === Number(match[1]) &&
    date.getUTCMonth() === Number(match[2]) - 1 &&
    date.getUTCDate() === Number(match[3])
  )
}

export function isExpiredPowerHistory(factoryDate: unknown, currentFactoryDate: string): boolean {
  return isFactoryDate(factoryDate) && isFactoryDate(currentFactoryDate) && factoryDate < currentFactoryDate
}

export function isPowerHistoryDocumentPath(path: string): boolean {
  return POWER_HISTORY_PATH_PATTERN.test(path)
}

export function getCurrentFactoryDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

export async function cleanupPowerHistoryForDate(db: Firestore, currentFactoryDate: string): Promise<number> {
  if (!isFactoryDate(currentFactoryDate)) throw new Error(`Invalid current factory date: ${currentFactoryDate}`)

  const devices = await db.collection("projects").doc("power-monitoring").collection("devices").get()
  let deletedCount = 0

  for (const device of devices.docs) {
    const historyQuery = device.ref
      .collection("history")
      .where("factoryDate", "<", currentFactoryDate)
      .limit(DELETE_BATCH_SIZE)
    let lastDocument: QueryDocumentSnapshot | undefined

    while (true) {
      const expiredHistory = await (lastDocument ? historyQuery.startAfter(lastDocument) : historyQuery).get()
      const expiredRefs = expiredHistory.docs
        .filter((document) => isPowerHistoryDocumentPath(document.ref.path))
        .filter((document) => isExpiredPowerHistory(document.data().factoryDate, currentFactoryDate))
        .map((document) => document.ref)

      if (expiredRefs.length > 0) {
        const batch = db.batch()
        for (const reference of expiredRefs) batch.delete(reference)
        await batch.commit()
        deletedCount += expiredRefs.length
      }

      if (expiredHistory.docs.length < DELETE_BATCH_SIZE) break
      lastDocument = expiredHistory.docs[expiredHistory.docs.length - 1]
    }
  }

  return deletedCount
}
