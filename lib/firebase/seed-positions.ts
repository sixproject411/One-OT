import {
  collection,
  getDocs,
  doc,
  setDoc,
  writeBatch,
  serverTimestamp,
} from "firebase/firestore"

import { db } from "./config"
import type { PositionFormData } from "@/lib/types/position"
import { generatePositionSlug } from "@/lib/types/position"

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

const SEED_POSITIONS: PositionFormData[] = [
  {
    name: "POM",
    department: "Production",
    level: "Manager",
    description: "Plant Operations Manager",
    order: 1,
    active: true,
  },
  {
    name: "SM TEKNIK",
    department: "Engineering",
    level: "Senior Manager",
    description: "Senior Manager - Engineering",
    order: 2,
    active: true,
  },
  {
    name: "SM PRODUKSI",
    department: "Production",
    level: "Senior Manager",
    description: "Senior Manager - Production",
    order: 3,
    active: true,
  },
  {
    name: "SM QC",
    department: "Quality Control",
    level: "Senior Manager",
    description: "Senior Manager - Quality Control",
    order: 4,
    active: true,
  },
  {
    name: "SPV TEKNIK",
    department: "Engineering",
    level: "Supervisor",
    description: "Supervisor - Engineering",
    order: 5,
    active: true,
  },
  {
    name: "SPV PRODUKSI",
    department: "Production",
    level: "Supervisor",
    description: "Supervisor - Production",
    order: 6,
    active: true,
  },
  {
    name: "KEPALA SHIFT TEKNIK",
    department: "Engineering",
    level: "Kepala Shift",
    description: "Kepala Shift - Engineering",
    order: 7,
    active: true,
  },
  {
    name: "KEPALA SHIFT PRODUKSI",
    department: "Production",
    level: "Kepala Shift",
    description: "Kepala Shift - Production",
    order: 8,
    active: true,
  },
  {
    name: "SPV QC",
    department: "Quality Control",
    level: "Supervisor",
    description: "Supervisor - Quality Control",
    order: 9,
    active: true,
  },
]

export async function getPositionsSeedStats(): Promise<SeedStats> {
  try {
    const snapshot = await getDocs(collection(db, "positions"))
    return {
      existingCount: snapshot.size,
      seedDataCount: SEED_POSITIONS.length,
      isEmpty: snapshot.empty,
    }
  } catch (error) {
    console.error("Get positions seed stats error:", error)
    throw error
  }
}

export async function seedPositionsAdditive(
  adminEmail: string
): Promise<SeedResult> {
  try {
    const snapshot = await getDocs(collection(db, "positions"))
    const existingSlugs = new Set(
      snapshot.docs.map((d) => d.data().slug as string)
    )

    let added = 0
    let skipped = 0

    const batch = writeBatch(db)

    for (const position of SEED_POSITIONS) {
      const slug = generatePositionSlug(position.name)

      if (existingSlugs.has(slug)) {
        skipped++
      } else {
        const docRef = doc(collection(db, "positions"))
        batch.set(docRef, {
          ...position,
          slug,
          permissions: [],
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
      message: `Added ${added} new position(s), skipped ${skipped} existing`,
      error: null,
    }
  } catch (error) {
    console.error("Seed positions additive error:", error)
    return {
      success: false,
      mode: "additive",
      message: "Failed to seed positions",
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}

export async function seedPositionsReplace(
  adminEmail: string
): Promise<SeedResult> {
  try {
    const snapshot = await getDocs(collection(db, "positions"))
    const deleted = snapshot.size

    const batch = writeBatch(db)

    snapshot.docs.forEach((docSnap) => {
      batch.delete(docSnap.ref)
    })

    SEED_POSITIONS.forEach((position) => {
      const slug = generatePositionSlug(position.name)
      const docRef = doc(collection(db, "positions"))
      batch.set(docRef, {
        ...position,
        slug,
        permissions: [],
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
      created: SEED_POSITIONS.length,
      message: `Deleted ${deleted} old position(s), created ${SEED_POSITIONS.length} new`,
      error: null,
    }
  } catch (error) {
    console.error("Seed positions replace error:", error)
    return {
      success: false,
      mode: "replace",
      message: "Failed to seed positions",
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}

export async function seedPositionsLegacy(adminEmail: string = "system") {
  const results = await Promise.allSettled(
    SEED_POSITIONS.map((position) => {
      const slug = generatePositionSlug(position.name)
      return setDoc(doc(collection(db, "positions")), {
        ...position,
        slug,
        permissions: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: adminEmail,
        updatedBy: adminEmail,
      })
    })
  )

  const succeeded = results.filter(
    (r) => r.status === "fulfilled"
  ).length
  const failed = results.filter((r) => r.status === "rejected").length

  return {
    succeeded,
    failed,
    total: SEED_POSITIONS.length,
    message: `Seeded ${succeeded}/${SEED_POSITIONS.length} positions${
      failed > 0 ? ` (${failed} failed)` : ""
    }`,
  }
}
