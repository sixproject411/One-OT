import { createPosition } from "./positions"
import type { PositionFormData } from "@/lib/types/position"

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

export async function seedPositions(adminEmail: string = "system") {
  const results = await Promise.allSettled(
    SEED_POSITIONS.map((position) => createPosition(position, adminEmail))
  )

  const succeeded = results.filter(
    (r) => r.status === "fulfilled" && r.value.error === null
  ).length
  const failed = results.filter(
    (r) => r.status === "rejected" || (r.status === "fulfilled" && r.value.error)
  ).length

  return {
    succeeded,
    failed,
    total: SEED_POSITIONS.length,
    message: `Seeded ${succeeded}/${SEED_POSITIONS.length} positions${
      failed > 0 ? ` (${failed} failed)` : ""
    }`,
  }
}
