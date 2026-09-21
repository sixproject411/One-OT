import { onValue, ref, update } from "firebase/database"
import { deleteObject, ref as storageRef, uploadBytesResumable } from "firebase/storage"

import type { PowerFirmwareRelease } from "@/features/power-monitoring/model/types"
import { buildPowerFirmwarePath, buildPowerFirmwareReleaseUpdates, isPowerFirmwareVersion, validatePowerFirmwareRelease } from "@/features/power-monitoring/lib/firmware-ota"
import { rtdb } from "@/lib/firebase/rtdb"
import { storage } from "@/lib/firebase/config"

const FIRMWARE_RELEASES_PATH = "/projects/power-monitoring/firmware"

export { buildPowerFirmwarePath, isPowerFirmwareVersion, validatePowerFirmwareRelease }

export function subscribeLatestPowerFirmwareRelease(onData: (release: PowerFirmwareRelease | null) => void, onError?: (error: Error) => void) {
  return onValue(ref(rtdb, `${FIRMWARE_RELEASES_PATH}/latest`), (snapshot) => {
    const raw = snapshot.val()
    if (!raw || typeof raw !== "object") return onData(null)
    const source = raw as Record<string, unknown>
    if (typeof source.version !== "string" || typeof source.path !== "string" || typeof source.size !== "number" || typeof source.uploadedAt !== "number") return onData(null)
    onData({ version: source.version, path: source.path, size: source.size, uploadedAt: source.uploadedAt })
  }, (error) => onError?.(error))
}

export async function uploadPowerFirmwareRelease(file: File, version: string, onProgress?: (value: number) => void): Promise<PowerFirmwareRelease> {
  const validationError = validatePowerFirmwareRelease(file, version)
  if (validationError) throw new Error(validationError)
  const release: PowerFirmwareRelease = { version, path: buildPowerFirmwarePath(version), size: file.size, uploadedAt: Date.now() }
  await new Promise<void>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef(storage, release.path), file, { contentType: "application/octet-stream" })
    task.on("state_changed", (snapshot) => onProgress?.(snapshot.totalBytes > 0 ? (snapshot.bytesTransferred / snapshot.totalBytes) * 100 : 0), reject, () => resolve())
  })
  try {
    // RTDB update publishes latest and history atomically. Remove object if publication fails.
    await update(ref(rtdb), buildPowerFirmwareReleaseUpdates(release))
  } catch (error) {
    await deleteObject(storageRef(storage, release.path)).catch((cleanupError) => {
      console.error("Gagal membersihkan firmware setelah publikasi gagal:", cleanupError)
    })
    throw error
  }
  return release
}
