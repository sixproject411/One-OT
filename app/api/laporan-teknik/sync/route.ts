import { NextRequest, NextResponse } from "next/server"
import { google } from "googleapis"
import { cert, getApps, initializeApp } from "firebase-admin/app"
import { getAuth } from "firebase-admin/auth"
import { getFirestore, Timestamp } from "firebase-admin/firestore"

function getServiceAccount() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as {
      project_id: string
      client_email: string
      private_key: string
    }
    return {
      projectId: parsed.project_id,
      clientEmail: parsed.client_email,
      privateKey: parsed.private_key.replace(/\\n/g, "\n"),
    }
  } catch {
    return null
  }
}

function formatTimestamp(value: unknown) {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString()
  }
  if (value && typeof value === "object" && "toDate" in value) {
    const dateValue = (value as { toDate: () => Date }).toDate()
    return dateValue.toISOString()
  }
  return ""
}

export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
    if (!token) {
      return NextResponse.json({ error: "Sesi login diperlukan." }, { status: 401 })
    }

    const serviceAccount = getServiceAccount()
    if (!serviceAccount) {
      return NextResponse.json(
        { error: "GOOGLE_SERVICE_ACCOUNT_JSON belum dikonfigurasi." },
        { status: 503 }
      )
    }
    const spreadsheetId = process.env.GOOGLE_SHEET_ID
    if (!spreadsheetId) {
      return NextResponse.json(
        { error: "GOOGLE_SHEET_ID belum dikonfigurasi." },
        { status: 503 }
      )
    }

    if (getApps().length === 0) {
      initializeApp({
        credential: cert({
          projectId: serviceAccount.projectId,
          clientEmail: serviceAccount.clientEmail,
          privateKey: serviceAccount.privateKey,
        }),
      })
    }

    const decodedToken = await getAuth().verifyIdToken(token)
    const db = getFirestore()

    // Endpoint ini menimpa seluruh Sheet dan menulis via Admin SDK.
    // Batasi hanya untuk admin.
    const userDoc = await db.collection("users").doc(decodedToken.uid).get()
    if (!userDoc.exists || userDoc.data()?.role !== "admin") {
      return NextResponse.json(
        { error: "Hanya admin yang dapat menyinkronkan laporan." },
        { status: 403 }
      )
    }

    const snapshot = await db
      .collection("projects")
      .doc("input-laporan-teknik")
      .collection("reports")
      .orderBy("createdAt", "desc")
      .limit(1000)
      .get()

    const headers = [
      "Nomor Laporan",
      "Tanggal Kejadian",
      "Line",
      "Area",
      "Mesin",
      "Kategori",
      "Prioritas",
      "Deskripsi",
      "Tindakan Sementara",
      "Pelapor",
      "Teknisi",
      "Status",
      "Downtime Menit",
      "Dibuat Pada",
      "Diperbarui Pada",
    ]

    const rows = snapshot.docs.map((document) => {
      const data = document.data()
      return [
        String(data.nomorLaporan ?? ""),
        formatTimestamp(data.tanggalKejadian),
        String(data.line ?? ""),
        String(data.area ?? ""),
        String(data.machineName ?? ""),
        String(data.kategori ?? ""),
        String(data.prioritas ?? ""),
        String(data.deskripsi ?? ""),
        String(data.tindakanSementara ?? ""),
        String(data.pelaporNama ?? ""),
        String(data.teknisiNama ?? ""),
        String(data.status ?? ""),
        Number(data.downtimeMenit ?? 0),
        formatTimestamp(data.createdAt),
        formatTimestamp(data.updatedAt),
      ]
    })

    const auth = new google.auth.JWT({
      email: serviceAccount.clientEmail,
      key: serviceAccount.privateKey,
      scopes: [
        "https://www.googleapis.com/auth/spreadsheets",
        "https://www.googleapis.com/auth/drive",
      ],
    })
    const sheets = google.sheets({ version: "v4", auth })
    const drive = google.drive({ version: "v3", auth })

    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: "Sheet1!A1",
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [headers, ...rows] },
    })

    const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID
    if (folderId) {
      const pdf = await drive.files.export(
        { fileId: spreadsheetId, mimeType: "application/pdf" },
        { responseType: "arraybuffer" }
      )
      await drive.files.create({
        requestBody: {
          name: `rekap-laporan-teknik-${new Date().toISOString().slice(0, 10)}.pdf`,
          mimeType: "application/pdf",
          parents: [folderId],
        },
        media: {
          mimeType: "application/pdf",
          body: Buffer.from(pdf.data as ArrayBuffer),
        },
        fields: "id,name,webViewLink",
      })
    }

    const batch = db.batch()
    const syncTime = Timestamp.now()
    snapshot.docs.forEach((document) => {
      batch.update(document.ref, {
        syncStatus: "synced",
        syncedAt: syncTime,
      })
    })
    if (!snapshot.empty) await batch.commit()

    return NextResponse.json({ synced: snapshot.size, spreadsheetId })
  } catch (error) {
    console.error("Laporan teknik Google sync failed:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Sinkronisasi Google gagal." },
      { status: 500 }
    )
  }
}
