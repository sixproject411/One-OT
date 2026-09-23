import { getApps, initializeApp } from "firebase-admin/app"
import { getFirestore } from "firebase-admin/firestore"
import { onSchedule } from "firebase-functions/v2/scheduler"

import { cleanupPowerHistoryForDate, getCurrentFactoryDate } from "./power-history-cleanup.js"

if (getApps().length === 0) initializeApp()

export const cleanupPowerHistory = onSchedule(
  {
    schedule: "0 0 * * *",
    timeZone: "Asia/Jakarta",
    retryCount: 3,
  },
  async () => {
    await cleanupPowerHistoryForDate(getFirestore(), getCurrentFactoryDate())
  },
)
