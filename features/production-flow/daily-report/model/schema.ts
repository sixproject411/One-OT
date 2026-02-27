export interface DailyReportProductRow {
  id: string
  name: string
  plan: number
  actual: number
}

export interface DailyReportLine {
  id: string
  lineNumber: number
  isOff: boolean
  mpCodes: string[]
  products: DailyReportProductRow[]
  badstock: {
    bb: number
    allu: number
    karton: number
  }
  notes: string
}

export interface DailyReportValues {
  meta: {
    siteTitle: string
    date: string
  }
  lines: DailyReportLine[]
  additionalNotes: string
}

export interface DailyReportTotals {
  totalPlan: number
  totalActual: number
  achievementPct: number
  avgBadstockBb: number
  avgBadstockAllu: number
  avgBadstockKarton: number
}

export function createEmptyProductRow(): DailyReportProductRow {
  return {
    id: crypto.randomUUID(),
    name: "",
    plan: 0,
    actual: 0,
  }
}

export function createEmptyLine(lineNumber: number): DailyReportLine {
  return {
    id: crypto.randomUUID(),
    lineNumber,
    isOff: false,
    mpCodes: [],
    products: [createEmptyProductRow()],
    badstock: {
      bb: 0,
      allu: 0,
      karton: 0,
    },
    notes: "",
  }
}

export function todayDateKey(): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
  return formatter.format(new Date())
}

export function createDefaultDailyReportValues(): DailyReportValues {
  return {
    meta: {
      siteTitle: "Laporan Produksi Harian",
      date: todayDateKey(),
    },
    lines: [createEmptyLine(1)],
    additionalNotes: "",
  }
}

export function computeDailyReportTotals(values: DailyReportValues): DailyReportTotals {
  let totalPlan = 0
  let totalActual = 0
  let weightedBb = 0
  let weightedAllu = 0
  let weightedKarton = 0

  for (const line of values.lines) {
    const linePlan = line.products.reduce((sum, item) => sum + (Number.isFinite(item.plan) ? item.plan : 0), 0)
    const lineActual = line.products.reduce((sum, item) => sum + (Number.isFinite(item.actual) ? item.actual : 0), 0)
    totalPlan += linePlan
    totalActual += lineActual

    weightedBb += line.badstock.bb * lineActual
    weightedAllu += line.badstock.allu * lineActual
    weightedKarton += line.badstock.karton * lineActual
  }

  const denom = totalActual > 0 ? totalActual : 1
  return {
    totalPlan,
    totalActual,
    achievementPct: totalPlan > 0 ? (totalActual / totalPlan) * 100 : 0,
    avgBadstockBb: weightedBb / denom,
    avgBadstockAllu: weightedAllu / denom,
    avgBadstockKarton: weightedKarton / denom,
  }
}

export function validateDailyReportValues(values: DailyReportValues): string[] {
  const errors: string[] = []
  if (!values.meta.date) errors.push("Tanggal wajib diisi.")
  if (!values.meta.siteTitle.trim()) errors.push("Judul laporan wajib diisi.")
  if (values.lines.length === 0) errors.push("Minimal ada satu line.")

  const seen = new Set<number>()
  for (const line of values.lines) {
    if (seen.has(line.lineNumber)) {
      errors.push(`Line ${line.lineNumber} duplikat.`)
    }
    seen.add(line.lineNumber)
    if (!line.isOff && line.products.every((product) => !product.name.trim())) {
      errors.push(`Line ${line.lineNumber} belum punya produk.`)
    }
  }

  return errors
}
