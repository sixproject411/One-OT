import { Cookie, Eye, Gauge, Settings } from "lucide-react"

import type { Project } from "@/lib/types/project"

export const PROJECTS: Project[] = [
  {
    id: "energy-monitoring",
    name: "UPA Energy Monitoring",
    description: "Real-time power consumption, peak load, and energy efficiency.",
    icon: Gauge,
    category: "monitoring",
    status: "active",
    href: "/projects/energy-monitoring",
    accent: "text-amber-500",
  },
  {
    id: "mixer-automation",
    name: "UPA Mixer Automation",
    description: "Automation control for mixing lines with live temperature checks.",
    icon: Settings,
    category: "automation",
    status: "active",
    href: "/projects/mixer-automation",
    accent: "text-sky-500",
  },
  {
    id: "biscuit-counter",
    name: "UPA Biscuit Counter",
    description: "Production counting and throughput tracking for biscuit lines.",
    icon: Cookie,
    category: "analytics",
    status: "active",
    href: "/projects/biscuit-counter",
    accent: "text-orange-500",
  },
  {
    id: "tray-watcher",
    name: "UPA Tray Watcher",
    description: "Tray movement tracking and loss detection across stations.",
    icon: Eye,
    category: "monitoring",
    status: "active",
    href: "/projects/tray-watcher",
    accent: "text-emerald-500",
  },
]
