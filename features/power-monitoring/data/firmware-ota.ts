import { onValue, ref, update } from "firebase/database"

import type { PowerFirmwareRelease } from "@/features/power-monitoring/model/types"
import { buildPowerFirmwarePath, buildPowerFirmwareReleaseUpdates, isPowerFirmwareVersion, validatePowerFirmwareRelease } from "@/features/power-monitoring/lib/firmware-ota"
import { rtdb } from "@/lib/firebase/rtdb"

const FIRMWARE_RELEASES_PATH = "/projects/power-monitoring/firmware"
const FIRMWARE_BUCKET = process.env.NEXT_PUBLIC_SUPABASE_FIRMWARE_BUCKET || "firmware"

export { buildPowerFirmwarePath, isPowerFirmwareVersion, validatePowerFirmwareRelease }

function requireFirmwareStorage() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) {
    throw new Error("Supabase Storage belum dikonfigurasi. Set NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY di .env.local.")
  }
  return { url, key }
}

function parseStorageError(responseText: string, status: number): string {
  try {
    const payload = JSON.parse(responseText) as { message?: string; error?: string }
    return payload.message || payload.error || `Storage request failed (${status})`
  } catch {
    return responseText.trim() || `Storage request failed (${status})`
  }
}

export function subscribeLatestPowerFirmwareRelease(onData: (release: PowerFirmwareRelease | null) => void, onError?: (error: Error) => void) {
  return onValue(ref(rtdb, `${FIRMWARE_RELEASES_PATH}/latest`), (snapshot) => {
    const raw = snapshot.val()
    if (!raw || typeof raw !== "object") return onData(null)
    const source = raw as Record<string, unknown>
    if (typeof source.version !== "string" || typeof source.path !== "string" || typeof source.size !== "number" || typeof source.uploadedAt !== "number") return onData(null)
    onData({ version: source.version, path: source.path, size: source.size, uploadedAt: source.uploadedAt })
  }, (error) => onError?.(error))
}

function uploadFirmwareObject(path: string, file: File, onProgress?: (value: number) => void): Promise<void> {
  const { url, key } = requireFirmwareStorage()
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("POST", `${url}/storage/v1/object/${FIRMWARE_BUCKET}/${path}`)
    xhr.setRequestHeader("apikey", key)
    xhr.setRequestHeader("Authorization", `Bearer ${key}`)
    xhr.setRequestHeader("x-upsert", "true")
    xhr.setRequestHeader("Content-Type", "application/octet-stream")
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.((event.loaded / event.total) * 100)
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100)
        resolve()
        return
      }
      reject(new Error(parseStorageError(xhr.responseText, xhr.status)))
    }
    xhr.onerror = () => reject(new Error("Network error saat mengunggah firmware ke Supabase Storage."))
    xhr.onabort = () => reject(new Error("Upload firmware dibatalkan."))
    xhr.send(file)
  })
}

async function deleteFirmwareObject(path: string): Promise<void> {
  const { url, key } = requireFirmwareStorage()
  const response = await fetch(`${url}/storage/v1/object/${FIRMWARE_BUCKET}/${path}`, {
    method: "DELETE",
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  })
  if (!response.ok && response.status !== 404) {
    throw new Error(parseStorageError(await response.text(), response.status))
  }
}

export async function uploadPowerFirmwareRelease(file: File, version: string, onProgress?: (value: number) => void): Promise<PowerFirmwareRelease> {
  const validationError = validatePowerFirmwareRelease(file, version)
  if (validationError) throw new Error(validationError)
  const release: PowerFirmwareRelease = { version, path: buildPowerFirmwarePath(version), size: file.size, uploadedAt: Date.now() }
  await uploadFirmwareObject(release.path, file, onProgress)
  try {
    // RTDB update publishes latest and history atomically. Remove object if publication fails.
    await update(ref(rtdb), buildPowerFirmwareReleaseUpdates(release))
  } catch (error) {
    await deleteFirmwareObject(release.path).catch((cleanupError) => {
      console.error("Gagal membersihkan firmware setelah publikasi gagal:", cleanupError)
    })
    throw error
  }
  return release
}
