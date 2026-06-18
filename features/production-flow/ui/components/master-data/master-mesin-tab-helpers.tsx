"use client"

import { Cog } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import type { MasterMesinFormData } from "@/features/production-flow/data/master/master-mesin-firestore"
import type { MasterMesinTypeFormData } from "@/features/production-flow/data/master/master-mesin-type-firestore"

// ── Types ──────────────────────────────────────────────────────────────────────

export type StatusFilter = "all" | "active" | "inactive"

// ── Constants ──────────────────────────────────────────────────────────────────

export const INITIAL_FORM: MasterMesinFormData = {
  mesinCode: "",
  mesinName: "",
  lineNumber: 0,
  mesinType: "",
  sortOrder: 0,
  color: "",
  isActive: true,
}

export const INITIAL_TYPE_FORM: MasterMesinTypeFormData = {
  typeName: "",
  isActive: true,
}

export const MESIN_COLOR_PRESETS = [
  { value: "", label: "Default" },
  { value: "#ef4444", label: "Merah" },
  { value: "#f97316", label: "Oranye" },
  { value: "#eab308", label: "Kuning" },
  { value: "#22c55e", label: "Hijau" },
  { value: "#06b6d4", label: "Cyan" },
  { value: "#3b82f6", label: "Biru" },
  { value: "#8b5cf6", label: "Ungu" },
  { value: "#ec4899", label: "Pink" },
  { value: "#6b7280", label: "Abu-abu" },
] as const

// ── Helpers ────────────────────────────────────────────────────────────────────

export function fuzzyMatch(query: string, ...targets: string[]): boolean {
  if (!query) return true
  const lower = query.toLowerCase()
  return targets.some((t) => t.toLowerCase().includes(lower))
}

export function formatLineNumber(n: number): string {
  return String(n).padStart(2, "0")
}

// ── Empty state ────────────────────────────────────────────────────────────────

export function EmptyState({ onAdd, hasLines }: { onAdd: () => void; hasLines: boolean }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center py-16 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
          <Cog className="h-7 w-7 text-muted-foreground" />
        </div>
        <h4 className="mb-1 text-sm font-semibold">Belum Ada Data Mesin</h4>
        <p className="mb-4 max-w-[280px] text-xs text-muted-foreground">
          {hasLines
            ? "Tambahkan mesin produksi untuk mengelola peralatan di setiap LINE."
            : "Tambahkan LINE terlebih dahulu di tab Master Data > LINE, kemudian tambahkan mesin."}
        </p>
        <Button onClick={onAdd} size="sm" disabled={!hasLines}>
          <Cog className="mr-1.5 h-4 w-4" />
          Tambah Mesin Pertama
        </Button>
      </CardContent>
    </Card>
  )
}
