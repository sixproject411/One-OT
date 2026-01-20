import { seedProjectsReplace } from "../lib/firebase/seed-projects"

async function migrate() {
  console.log("🚀 Starting project migration to Firestore...")
  console.log("📝 This will:")
  console.log("  1. Delete all existing projects in Firestore")
  console.log("  2. Create 4 new projects with full metadata")
  console.log("")

  try {
    const result = await seedProjectsReplace("system-migration@otgroup.com")

    if (result.success) {
      console.log("✅ Migration completed successfully!")
      console.log(`   ${result.message}`)
      console.log("")
      console.log("👉 Next steps:")
      console.log("   1. Verify projects in Firebase Console")
      console.log("   2. Test admin panel at /admin/projects")
      console.log("   3. Delete this migration script")
    } else {
      console.error("❌ Migration failed:")
      console.error(`   ${result.error}`)
      process.exit(1)
    }
  } catch (error) {
    console.error("❌ Unexpected error during migration:")
    console.error(error)
    process.exit(1)
  }
}

migrate()
