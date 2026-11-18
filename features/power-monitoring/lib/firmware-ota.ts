const FIRMWARE_PATH_PREFIX = "firmware/power-monitoring/UPAPowerMonitorV1"
const MAX_FIRMWARE_SIZE_BYTES = 5 * 1024 * 1024
const FIRMWARE_RELEASES_PATH = "/projects/power-monitoring/firmware"
const POWER_FIRMWARE_VERSION_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/

export function isPowerFirmwareVersion(version: string): boolean {
  return POWER_FIRMWARE_VERSION_PATTERN.test(version)
}

export function buildPowerFirmwarePath(version: string): string {
  return `${FIRMWARE_PATH_PREFIX}/${version}.bin`
}

// RTDB keys reject ".", so the semantic version is encoded for the history key.
export function buildPowerFirmwareHistoryKey(version: string): string {
  return version.replace(/\./g, "_")
}

export function buildPowerFirmwareReleaseUpdates(release: { version: string; path: string; size: number; uploadedAt: number }): Record<string, typeof release> {
  return {
    [`${FIRMWARE_RELEASES_PATH}/latest`]: release,
    [`${FIRMWARE_RELEASES_PATH}/history/${buildPowerFirmwareHistoryKey(release.version)}`]: release,
  }
}

export function validatePowerFirmwareRelease(file: Pick<File, "name" | "size">, version: string): string | null {
  if (!isPowerFirmwareVersion(version)) return "Version must use semantic format X.Y.Z."
  if (!file.name.toLowerCase().endsWith(".bin")) return "Firmware file must use .bin extension."
  if (file.size <= 0 || file.size > MAX_FIRMWARE_SIZE_BYTES) return "Firmware file must be 5 MB or smaller."
  return null
}
