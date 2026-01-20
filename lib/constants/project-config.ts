export const PROJECT_CATEGORIES = [
  "monitoring",
  "automation",
  "analytics",
  "quality-control",
  "reporting",
  "maintenance",
] as const

export type ProjectCategory = (typeof PROJECT_CATEGORIES)[number]

export const ACCENT_COLORS = [
  "amber",
  "sky",
  "orange",
  "emerald",
  "violet",
  "rose",
  "cyan",
  "indigo",
] as const

export type AccentColor = (typeof ACCENT_COLORS)[number]

export const ACCENT_COLOR_MAP: Record<AccentColor, {
  text: string
  bg: string
  border: string
  ring: string
}> = {
  amber: {
    text: "text-amber-500",
    bg: "bg-amber-500/10",
    border: "border-amber-500/20",
    ring: "ring-amber-500/20",
  },
  sky: {
    text: "text-sky-500",
    bg: "bg-sky-500/10",
    border: "border-sky-500/20",
    ring: "ring-sky-500/20",
  },
  orange: {
    text: "text-orange-500",
    bg: "bg-orange-500/10",
    border: "border-orange-500/20",
    ring: "ring-orange-500/20",
  },
  emerald: {
    text: "text-emerald-500",
    bg: "bg-emerald-500/10",
    border: "border-emerald-500/20",
    ring: "ring-emerald-500/20",
  },
  violet: {
    text: "text-violet-500",
    bg: "bg-violet-500/10",
    border: "border-violet-500/20",
    ring: "ring-violet-500/20",
  },
  rose: {
    text: "text-rose-500",
    bg: "bg-rose-500/10",
    border: "border-rose-500/20",
    ring: "ring-rose-500/20",
  },
  cyan: {
    text: "text-cyan-500",
    bg: "bg-cyan-500/10",
    border: "border-cyan-500/20",
    ring: "ring-cyan-500/20",
  },
  indigo: {
    text: "text-indigo-500",
    bg: "bg-indigo-500/10",
    border: "border-indigo-500/20",
    ring: "ring-indigo-500/20",
  },
}

export function getAccentClasses(color: AccentColor) {
  return ACCENT_COLOR_MAP[color]
}
