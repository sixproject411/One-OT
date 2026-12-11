import {
  collection,
  getDocs,
  doc,
  writeBatch,
  serverTimestamp,
} from "firebase/firestore"
import { db } from "./config"

const SEED_PROJECTS_DATA = [
  {
    id: "energy-monitoring",
    name: "UPA Energy Monitoring",
    description: "Real-time power consumption, peak load, and energy efficiency.",
    iconName: "Gauge",
    category: "monitoring" as const,
    accentColor: "amber" as const,
    status: "active" as const,
    statusReason: "",
    order: 10,
  },
  {
    id: "input-laporan-teknik",
    name: "Input Laporan Teknik",
    description: "Input dan pemantauan laporan perbaikan serta pemeliharaan mesin.",
    iconName: "ClipboardList",
    category: "operations" as const,
    accentColor: "blue" as const,
    status: "active" as const,
    statusReason: "",
    order: 15,
  },
  {
    id: "daftar-kerusakan-mesin",
    name: "Daftar Kerusakan Mesin",
    description: "Laporan potensi kerusakan mesin & order perbaikan lintas divisi ke Divisi Teknik dengan verifikasi 5 tahap.",
    iconName: "ClipboardList",
    category: "maintenance" as const,
    accentColor: "rose" as const,
    status: "active" as const,
    statusReason: "",
    order: 16,
  },
  {
    id: "mixer-automation",
    name: "UPA Mixer Automation",
    description: "Automation control for mixing lines with live temperature checks.",
    iconName: "Settings",
    category: "automation" as const,
    accentColor: "sky" as const,
    status: "active" as const,
    statusReason: "",
    order: 20,
  },
  {
    id: "biscuit-counter",
    name: "UPA Biscuit Counter",
    description: "Production counting and throughput tracking for biscuit lines.",
    iconName: "Cookie",
    category: "analytics" as const,
    accentColor: "orange" as const,
    status: "active" as const,
    statusReason: "",
    order: 30,
  },
  {
    id: "tray-watcher",
    name: "UPA Tray Watcher",
    description: "Tray movement tracking and loss detection across stations.",
    iconName: "Eye",
    category: "monitoring" as const,
    accentColor: "emerald" as const,
    status: "active" as const,
    statusReason: "",
    order: 40,
  },
]

export interface SeedResult {
  success: boolean
  mode: "additive" | "replace"
  added?: number
  skipped?: number
  deleted?: number
  created?: number
  message: string
  error: string | null
}

export interface SeedStats {
  existingCount: number
  seedDataCount: number
  isEmpty: boolean
}

export async function getProjectsSeedStats(): Promise<SeedStats> {
  try {
    const snapshot = await getDocs(collection(db, "projects"))
    return {
      existingCount: snapshot.size,
      seedDataCount: SEED_PROJECTS_DATA.length,
      isEmpty: snapshot.empty,
    }
  } catch (error) {
    console.error("Get projects seed stats error:", error)
    throw error
  }
}

export async function seedProjectsAdditive(
  adminEmail: string
): Promise<SeedResult> {
  try {
    const snapshot = await getDocs(collection(db, "projects"))
    const existingIds = new Set(snapshot.docs.map((d) => d.id))

    let added = 0
    let skipped = 0

    const batch = writeBatch(db)

    for (const project of SEED_PROJECTS_DATA) {
      if (existingIds.has(project.id)) {
        skipped++
      } else {
        const docRef = doc(db, "projects", project.id)
        batch.set(docRef, {
          ...project,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: adminEmail,
          updatedBy: adminEmail,
        })
        added++
      }
    }

    if (added > 0) {
      await batch.commit()
    }

    return {
      success: true,
      mode: "additive",
      added,
      skipped,
      message: `Added ${added} new project(s), skipped ${skipped} existing`,
      error: null,
    }
  } catch (error) {
    console.error("Seed projects additive error:", error)
    return {
      success: false,
      mode: "additive",
      message: "Failed to seed projects",
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}

export async function seedProjectsReplace(
  adminEmail: string
): Promise<SeedResult> {
  try {
    const snapshot = await getDocs(collection(db, "projects"))
    const deleted = snapshot.size

    const batch = writeBatch(db)

    snapshot.docs.forEach((docSnap) => {
      batch.delete(docSnap.ref)
    })

    SEED_PROJECTS_DATA.forEach((project) => {
      const docRef = doc(db, "projects", project.id)
      batch.set(docRef, {
        ...project,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: adminEmail,
        updatedBy: adminEmail,
      })
    })

    await batch.commit()

    return {
      success: true,
      mode: "replace",
      deleted,
      created: SEED_PROJECTS_DATA.length,
      message: `Deleted ${deleted} old project(s), created ${SEED_PROJECTS_DATA.length} new`,
      error: null,
    }
  } catch (error) {
    console.error("Seed projects replace error:", error)
    return {
      success: false,
      mode: "replace",
      message: "Failed to seed projects",
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}
