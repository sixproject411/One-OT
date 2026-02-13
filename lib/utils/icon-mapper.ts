import {
  Gauge,
  Activity,
  BarChart3,
  TrendingUp,
  Eye,
  Monitor,
  PieChart,
  LineChart,
  AreaChart,
  Radio,
  Radar,
  Signal,
  Settings,
  Cog,
  Zap,
  PlayCircle,
  Power,
  Cpu,
  HardDrive,
  Server,
  Database,
  Workflow,
  Cookie,
  Package,
  Box,
  Layers,
  Grid3X3,
  Factory,
  Boxes,
  Container,
  Truck,
  Warehouse,
  CheckCircle,
  Shield,
  Award,
  Target,
  Microscope,
  ShieldCheck,
  BadgeCheck,
  Flame,
  Droplet,
  Wind,
  Thermometer,
  Battery,
  Lightbulb,
  ClipboardList,
  FileText,
  CalendarDays,
  type LucideIcon,
} from "lucide-react"

export const ICON_MAP: Record<string, LucideIcon> = {
  Gauge,
  Activity,
  BarChart3,
  TrendingUp,
  Eye,
  Monitor,
  PieChart,
  LineChart,
  AreaChart,
  Radio,
  Radar,
  Signal,
  Settings,
  Cog,
  Zap,
  PlayCircle,
  Power,
  Cpu,
  HardDrive,
  Server,
  Database,
  Workflow,
  Cookie,
  Package,
  Box,
  Layers,
  Grid3X3,
  Factory,
  Boxes,
  Container,
  Truck,
  Warehouse,
  CheckCircle,
  Shield,
  Award,
  Target,
  Microscope,
  ShieldCheck,
  BadgeCheck,
  Flame,
  Droplet,
  Wind,
  Thermometer,
  Battery,
  Lightbulb,
  ClipboardList,
  FileText,
  CalendarDays,
}

export const AVAILABLE_ICONS = Object.keys(ICON_MAP) as Array<keyof typeof ICON_MAP>

export function getIconComponent(iconName: string): LucideIcon {
  return ICON_MAP[iconName] || Gauge
}

export function isValidIconName(iconName: string): boolean {
  return iconName in ICON_MAP
}

export const ICON_CATEGORIES = {
  "Monitoring & Analytics": [
    "Gauge", "Activity", "BarChart3", "TrendingUp",
    "Eye", "Monitor", "PieChart", "LineChart",
    "AreaChart", "Radio", "Radar", "Signal"
  ],
  "Automation & Control": [
    "Settings", "Cog", "Zap", "PlayCircle",
    "Power", "Cpu", "HardDrive", "Server",
    "Database", "Workflow"
  ],
  "Production & Manufacturing": [
    "Cookie", "Package", "Box", "Layers",
    "Grid3X3", "Factory", "Boxes", "Container",
    "Truck", "Warehouse"
  ],
  "Quality & Safety": [
    "CheckCircle", "Shield", "Award", "Target",
    "Microscope", "ShieldCheck", "BadgeCheck"
  ],
  "Utilities & Sensors": [
    "Flame", "Droplet", "Wind", "Thermometer",
    "Battery", "Lightbulb"
  ],
  "Management & Logs": [
    "ClipboardList", "FileText", "CalendarDays"
  ]
} as const
