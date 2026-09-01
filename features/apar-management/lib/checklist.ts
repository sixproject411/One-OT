import { APAR_CHECKLIST_KEYS } from "@/features/apar-management/model/constants"
import type {
  AparChecklist,
  AparChecklistKey,
  AparInspectionResult,
  AparResult,
} from "@/features/apar-management/model/types"

export function deriveInspectionResult(checklist: AparChecklist): AparResult {
  return Object.values(checklist).some((value) => value === "N.OK") ? "N.OK" : "OK"
}

export function getFailedChecklistCategories(checklist: AparChecklist): AparChecklistKey[] {
  return APAR_CHECKLIST_KEYS.filter((key) => checklist[key] === "N.OK")
}

export function getInspectionResult(checklist: AparChecklist): AparInspectionResult {
  return {
    checklist,
    result: deriveInspectionResult(checklist),
    failedCategories: getFailedChecklistCategories(checklist),
  }
}
