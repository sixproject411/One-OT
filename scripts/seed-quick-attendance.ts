import { seedQuickAttendanceMasterData } from "../lib/firebase/seed-quick-attendance"

const PROJECT_ID = "quick-attendance"
const ADMIN_EMAIL = "iwan.dwp@gmail.com"

async function seed() {
  console.log("🚀 Seeding Quick Attendance master data...")
  console.log(`📁 Project: ${PROJECT_ID}`)

  const result = await seedQuickAttendanceMasterData(PROJECT_ID, ADMIN_EMAIL)

  if (!result.success) {
    console.error("❌ Seed gagal:")
    console.error(`   ${result.error ?? result.message}`)
    process.exit(1)
  }

  console.log("✅ Seed berhasil")
  console.log(`   ${result.message}`)
}

seed().catch((error) => {
  console.error("❌ Unexpected seed error:")
  console.error(error)
  process.exit(1)
})
