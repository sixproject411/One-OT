import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  type Unsubscribe,
} from "firebase/firestore"

import {
  createDefaultShiftReportBuilderConfig,
  type ShiftReportBuilderConfig,
} from "@/features/shift-report-builder/model/schema"
import { db } from "@/lib/firebase/config"

const CONFIG_COLLECTION = "shiftReportBuilderConfig"
const CONFIG_DOC_ID = "latest"

interface SaveConfigInput {
  projectId: string
  config: Pick<ShiftReportBuilderConfig, "employees" | "products" | "roles">
  updatedBy: {
    uid: string
    fullName?: string
  }
}

function configDocRef(projectId: string) {
  return doc(db, "projects", projectId, CONFIG_COLLECTION, CONFIG_DOC_ID)
}

function normalizeList(items: string[]): string[] {
  const seen = new Set<string>()

  return items
    .map((item) => item.trim().replace(/\s+/g, " "))
    .filter(Boolean)
    .filter((item) => {
      const key = item.toLocaleLowerCase()
      if (seen.has(key)) {
        return false
      }

      seen.add(key)
      return true
    })
    .sort((first, second) => first.localeCompare(second, undefined, { sensitivity: "base" }))
}

export function subscribeShiftReportBuilderConfig(
  projectId: string,
  onData: (config: ShiftReportBuilderConfig) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    configDocRef(projectId),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(createDefaultShiftReportBuilderConfig())
        return
      }

      const raw = snapshot.data() as Record<string, unknown>
      const updatedAt = raw.updatedAt instanceof Timestamp ? raw.updatedAt.toDate() : null
      const updatedBy = raw.updatedBy

      onData({
        employees: Array.isArray(raw.employees) ? normalizeList(raw.employees.filter((item): item is string => typeof item === "string")) : [],
        products: Array.isArray(raw.products) ? normalizeList(raw.products.filter((item): item is string => typeof item === "string")) : [],
        roles: Array.isArray(raw.roles) ? normalizeList(raw.roles.filter((item): item is string => typeof item === "string")) : [],
        updatedAt,
        updatedBy:
          updatedBy && typeof updatedBy === "object" && typeof (updatedBy as { uid?: unknown }).uid === "string"
            ? {
                uid: (updatedBy as { uid: string }).uid,
                fullName:
                  typeof (updatedBy as { fullName?: unknown }).fullName === "string"
                    ? (updatedBy as { fullName: string }).fullName
                    : undefined,
              }
            : null,
      })
    },
    (error) => onError?.(error)
  )
}

export async function saveShiftReportBuilderConfig({
  projectId,
  config,
  updatedBy,
}: SaveConfigInput): Promise<void> {
  await setDoc(
    configDocRef(projectId),
    {
      employees: normalizeList(config.employees),
      products: normalizeList(config.products),
      roles: normalizeList(config.roles),
      updatedAt: serverTimestamp(),
      updatedBy,
    },
    { merge: true }
  )
}
