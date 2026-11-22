/**
 * Web app Apps Script untuk menyalin foto laporan teknik ke Google Drive.
 *
 * Script ini dijalankan sebagai pemilik folder (bukan service account), sehingga
 * memakai kuota Drive pemilik folder. Dipanggil oleh helper Next.js:
 *   lib/google/laporan-teknik-sync.ts -> uploadViaAppsScript()
 *
 * Setup di https://script.google.com:
 * 1. Buat project script baru, paste seluruh isi file ini, simpan.
 * 2. Project Settings -> Script Properties, tambahkan:
 *      UPLOAD_SECRET     = rahasia bersama dengan env GOOGLE_DRIVE_UPLOAD_SECRET
 *      DRIVE_FOLDER_ID   = ID folder Drive tujuan
 * 3. Deploy -> New deployment -> Web app:
 *      Execute as:       Me
 *      Who has access:   Anyone
 *    Setelah deploy, salin Web app URL ke env GOOGLE_DRIVE_UPLOAD_WEBHOOK_URL.
 *
 * Contract request POST (JSON):
 *   { secret, folderId, fileName, mimeType, base64 }
 * Contract response:
 *   { ok: true, id: "<fileId>", url: "https://drive.google.com/file/d/<id>/view" }
 *   { ok: false, error: "<pesan>" }
 *
 * Jangan menaruh secret di source script. Simpan di Script Properties.
 */

function doGet() {
  return respond({ ok: true, service: "laporan-teknik-drive-upload" })
}

function doPost(e) {
  if (!e || !e.postData || !e.postData.contents) {
    return respond({ ok: false, error: "Request body kosong" })
  }

  let payload
  try {
    payload = JSON.parse(e.postData.contents)
  } catch (error) {
    return respond({ ok: false, error: "JSON tidak valid" })
  }

  const properties = PropertiesService.getScriptProperties()
  const secret = properties.getProperty("UPLOAD_SECRET")
  if (!secret || payload.secret !== secret) {
    return respond({ ok: false, error: "Unauthorized" })
  }

  const folderId = properties.getProperty("DRIVE_FOLDER_ID")
  if (!folderId) {
    return respond({ ok: false, error: "DRIVE_FOLDER_ID belum diset di Script Properties" })
  }

  const fileName = String(payload.fileName || "").trim().slice(0, 180)
  if (!fileName) {
    return respond({ ok: false, error: "fileName wajib diisi" })
  }

  try {
    const folder = DriveApp.getFolderById(folderId)
    const existing = folder.getFilesByName(fileName)
    let file = existing.hasNext() ? existing.next() : null

    if (!file) {
      if (typeof payload.base64 !== "string" || payload.base64.length === 0) {
        return respond({ ok: false, error: "base64 wajib diisi untuk file baru" })
      }
      const bytes = Utilities.base64Decode(payload.base64)
      const mimeType = String(payload.mimeType || "application/octet-stream")
      file = folder.createFile(Utilities.newBlob(bytes, mimeType, fileName))
    }

    return respond({
      ok: true,
      id: file.getId(),
      url: "https://drive.google.com/file/d/" + file.getId() + "/view",
    })
  } catch (error) {
    return respond({ ok: false, error: String(error && error.message ? error.message : error) })
  }
}

function respond(body) {
  return ContentService.createTextOutput(JSON.stringify(body))
    .setMimeType(ContentService.MimeType.JSON)
}
