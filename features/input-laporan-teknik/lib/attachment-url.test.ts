import assert from "node:assert/strict"
import test from "node:test"

import {
  buildAttachmentSourceChain,
  getAttachmentImageUrl,
  getAttachmentOpenUrl,
  isArchivedAttachment,
} from "./attachment-url"
import type { ReportAttachment } from "../model/types"

function attachment(overrides: Partial<ReportAttachment> = {}): ReportAttachment {
  return {
    name: "foto.jpg",
    path: "projects/input-laporan-teknik/reports/a/attachments/foto.jpg",
    downloadUrl: "https://supabase.example/foto.jpg",
    contentType: "image/jpeg",
    size: 400_000,
    createdAt: null,
    ...overrides,
  }
}

test("foto hot memakai thumbnail Supabase di tabel dan file asli di detail", () => {
  const item = attachment({ thumbnailUrl: "https://supabase.example/thumb.webp" })
  assert.equal(isArchivedAttachment(item), false)
  assert.equal(getAttachmentImageUrl(item, "thumb"), "https://supabase.example/thumb.webp")
  assert.equal(getAttachmentImageUrl(item, "full"), "https://supabase.example/foto.jpg")
})

test("foto archived dibaca dari Drive dan tidak memakai URL Supabase", () => {
  const item = attachment({
    storageState: "archived",
    driveFileId: "drive-123",
    driveWebViewLink: "https://drive.google.com/file/d/drive-123/view",
    thumbnailUrl: "https://supabase.example/thumb.webp",
  })
  assert.equal(isArchivedAttachment(item), true)
  assert.equal(
    getAttachmentImageUrl(item, "thumb"),
    "https://drive.google.com/thumbnail?id=drive-123&sz=w200"
  )
  assert.equal(
    getAttachmentImageUrl(item, "full"),
    "https://drive.google.com/thumbnail?id=drive-123&sz=w1600"
  )
  assert.equal(getAttachmentOpenUrl(item), "https://drive.google.com/file/d/drive-123/view")
})

test("rantai fallback hanya berisi URL unik yang tersedia", () => {
  const hot = attachment({ thumbnailUrl: "https://supabase.example/thumb.webp" })
  assert.deepEqual(buildAttachmentSourceChain(hot, "thumb", "https://signed.example/foto.jpg"), [
    "https://supabase.example/thumb.webp",
    "https://supabase.example/foto.jpg",
    "https://signed.example/foto.jpg",
  ])

  const archived = attachment({ storageState: "archived", driveFileId: "drive-123" })
  assert.deepEqual(buildAttachmentSourceChain(archived, "thumb", "https://signed.example/foto.jpg"), [
    "https://drive.google.com/thumbnail?id=drive-123&sz=w200",
    "https://lh3.googleusercontent.com/d/drive-123=w200",
  ])
})

test("foto archived tanpa file Drive tidak menghasilkan URL gambar", () => {
  const item = attachment({ storageState: "archived" })
  assert.equal(getAttachmentImageUrl(item, "thumb"), null)
  assert.deepEqual(buildAttachmentSourceChain(item, "thumb", null), [])
  assert.equal(getAttachmentOpenUrl(item), null)
})
