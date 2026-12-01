import { NextResponse } from "next/server"
import { getAuth } from "firebase-admin/auth"

import { getAdminApp, getAdminDb } from "@/lib/firebase/admin-app"

export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
  if (!token) {
    return NextResponse.json({ error: "Sesi login diperlukan." }, { status: 401 })
  }

  try {
    const decoded = await getAuth(getAdminApp()).verifyIdToken(token)
    const userDoc = await getAdminDb().collection("users").doc(decoded.uid).get()
    if (!userDoc.exists || userDoc.data()?.role !== "admin") {
      return NextResponse.json({ error: "Akses khusus admin." }, { status: 403 })
    }

    const sheetId = process.env.GOOGLE_SHEET_ID?.trim()
    const driveFolderId = process.env.GOOGLE_DRIVE_FOLDER_ID?.trim()

    return NextResponse.json({
      sheetUrl: sheetId ? `https://docs.google.com/spreadsheets/d/${sheetId}/edit` : null,
      driveUrl: driveFolderId ? `https://drive.google.com/drive/folders/${driveFolderId}` : null,
    })
  } catch (error) {
    console.error("laporan-teknik google-links error:", error)
    return NextResponse.json({ error: "Gagal memuat tautan Google." }, { status: 500 })
  }
}
