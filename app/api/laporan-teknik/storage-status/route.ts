import { NextResponse } from "next/server"
import { getAuth } from "firebase-admin/auth"

import { getAdminApp, getAdminDb } from "@/lib/firebase/admin-app"
import {
  getRetentionConfig,
} from "@/features/input-laporan-teknik/data/storage-retention"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
  if (!token) return NextResponse.json({ error: "Sesi login diperlukan." }, { status: 401 })

  try {
    await getAuth(getAdminApp()).verifyIdToken(token)
    const config = getRetentionConfig()
    const snapshot = await getAdminDb()
      .collection("projects")
      .doc("input-laporan-teknik")
      .collection("meta")
      .doc("storage-usage")
      .get()
    const data = snapshot.data()

    return NextResponse.json({
      totalBytes: Number(data?.totalBytes ?? 0),
      budgetBytes: Number(data?.budgetBytes ?? config.budgetBytes),
      highWaterBytes: Number(data?.highWaterBytes ?? config.highWaterBytes),
      lowWaterBytes: Number(data?.lowWaterBytes ?? config.lowWaterBytes),
      archivedCount: Number(data?.archivedCount ?? 0),
      skippedCount: Number(data?.skippedCount ?? 0),
      updatedAt: typeof data?.lastRunAt === "string" ? data.lastRunAt : null,
    })
  } catch (error) {
    console.error("laporan-teknik storage-status error:", error)
    return NextResponse.json({ error: "Gagal membaca status storage." }, { status: 500 })
  }
}
