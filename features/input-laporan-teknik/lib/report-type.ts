import type { TechnicalRecordType } from "../model/types"

/**
 * LKM, PM, LKT, dan laporan lama (tanpa recordType) mengikuti alur status.
 * Meteran hanya dicatat, tidak punya transisi status.
 */
export function isWorkflowRecordType(recordType?: TechnicalRecordType): boolean {
  return !recordType || recordType === "lkm" || recordType === "pm" || recordType === "lkt"
}
