import type { Metadata } from "next"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import {
  Activity,
  Building2,
  Factory,
  Code2,
  Target,
  Lightbulb,
  Users,
  Award,
  Calendar,
  MapPin,
  Globe,
  Package,
  Zap,
  TrendingUp,
  ShieldCheck,
  Heart,
  Sparkles,
} from "lucide-react"

export const metadata: Metadata = {
  title: "About - OT-UPA Insight",
  description: "Informasi tentang OT Group, PT. Ultra Prima Abadi, dan OT-UPA-Insight Project",
}

const otGroupTimeline = [
  { year: "1948", event: "Dimulai dengan minuman kesehatan tradisional di Semarang" },
  { year: "1984", event: "Ekspansi ke produk perawatan pribadi (FORMULA toothpaste & toothbrush)" },
  { year: "1995", event: "Rebranding dari ADA menjadi ORANG TUA" },
  { year: "2004", event: "Modernisasi logo dan identitas perusahaan" },
  { year: "2011", event: "PT CASA VERDE INDONESIA - hygiene & sanitation business" },
  { year: "2016", event: "Peluncuran Crystalline mineral water" },
  { year: "2019", event: "Masuk bisnis susu dengan brand Tango" },
  { year: "2020", event: "Ekspansi produk sanitizer PRIMA PROTECT+" },
]

const otGroupValues = [
  {
    name: "In God We Trust",
    description: "Faith to God within work (OBEDIENCE)",
    icon: Heart,
  },
  {
    name: "Integrity",
    description: "Honest, uncompromising towards fraudulence/deviation",
    icon: ShieldCheck,
  },
  {
    name: "Relationship",
    description: "Healthy relationship between all stakeholders",
    icon: Users,
  },
  {
    name: "Winning Spirit",
    description: "Passion and determination to overcome obstacles",
    icon: TrendingUp,
  },
  {
    name: "Innovation",
    description: "Courage to change and discover innovative solutions",
    icon: Lightbulb,
  },
]

const otGroupBrands = [
  "Formula",
  "Tango",
  "Teh Gelas",
  "MintZ",
  "Blaster",
  "Oops",
  "Kiranti",
  "Fullo",
  "Klop",
  "Chizmill",
  "Jagak",
  "Walut",
  "Crystalline",
  "Prima Protect+",
]

const upaProductCategories = [
  {
    category: "Confectioneries",
    products: ["Wafer", "Waffle", "Candies", "Snacks"],
    brands: ["Tango", "Oops", "Fullo", "Klop"],
  },
  {
    category: "Beverages",
    products: ["Ready to Drink Tea", "Mineral Water", "Healthy Drinks"],
    brands: ["Teh Gelas", "Teh Kotak", "Fruit Tea", "Crystalline"],
  },
  {
    category: "Personal Care",
    products: ["Toothpaste", "Toothbrush", "Mouth Care"],
    brands: ["Formula", "Kiranti"],
  },
]

const projectFeatures = [
  {
    title: "Real-time Monitoring",
    description: "Live status equipment, operational parameters, production metrics",
    icon: Activity,
  },
  {
    title: "Alert System",
    description: "Instant notifications untuk anomalies dengan configurable thresholds",
    icon: Zap,
  },
  {
    title: "Reports & Analytics",
    description: "Production reports, utilization metrics, energy consumption analysis",
    icon: Award,
  },
  {
    title: "User Management",
    description: "Role-based access control untuk different user levels",
    icon: Users,
  },
]

const targetUsers = [
  { role: "Plant Workers", access: "View status, acknowledge alerts, view production counts" },
  { role: "Supervisors", access: "Monitor performance, generate reports, manage alerts" },
  { role: "Engineers (R&D)", access: "Configure settings, add devices, system admin" },
  { role: "Management", access: "Executive dashboards, KPIs, performance analytics" },
]

export default function AboutPage() {
  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <div className="mb-6 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.4em] text-muted-foreground">
          Information
        </p>
        <h1 className="text-3xl font-semibold text-foreground sm:text-4xl">
          About OT-UPA-Insight
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
          Informasi tentang OT Group, PT. Ultra Prima Abadi, dan project monitoring system ini.
        </p>
      </div>

      <Tabs defaultValue="ot-group" className="space-y-6">
        <TabsList className="w-full justify-start sm:w-auto sm:justify-center">
          <TabsTrigger value="ot-group" className="gap-1.5" aria-label="OT Group">
            <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">OT</span>
            <span className="hidden sm:inline">OT Group</span>
          </TabsTrigger>
          <TabsTrigger value="upa" className="gap-1.5" aria-label="PT. Ultra Prima Abadi">
            <Factory className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">UPA</span>
            <span className="hidden sm:inline">PT. Ultra Prima Abadi</span>
          </TabsTrigger>
          <TabsTrigger value="project" className="gap-1.5" aria-label="OT-UPA-Insight">
            <Code2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Insight</span>
            <span className="hidden sm:inline">OT-UPA-Insight</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="ot-group" className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-primary" />
                  <CardTitle>Tentang OT Group</CardTitle>
                </div>
                <CardDescription>
                  Perusahaan consumer goods terkemuka di Indonesia
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex items-center gap-2 rounded-lg bg-muted/50 p-3">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">Didirikan</p>
                      <p className="text-sm font-medium">1948</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg bg-muted/50 p-3">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">Kantor Pusat</p>
                      <p className="text-sm font-medium">Jakarta, Indonesia</p>
                    </div>
                  </div>
                </div>
                <Separator />
                <p className="text-sm text-muted-foreground">
                  OT (Orang Tua Group) adalah perusahaan consumer goods yang memproduksi berbagai
                  kebutuhan sehari-hari. Bermula dari minuman kesehatan tradisional dengan bahan
                  berkualitas tinggi dan proses terstandar, OT berevolusi menjadi perusahaan modern
                  tanpa melupakan nilai-nilai positif yang ditanamkan pendirinya.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Target className="h-5 w-5 text-primary" />
                  <CardTitle>Visi & Misi</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg bg-primary/5 p-4">
                  <p className="text-xs text-muted-foreground">VISI</p>
                  <p className="text-xl font-bold text-primary">GO BEYOND</p>
                </div>
                <div className="rounded-lg bg-muted/50 p-4">
                  <p className="text-xs text-muted-foreground">MISI</p>
                  <p className="text-sm text-muted-foreground">
                    We exist to brighten and delight the lives of Customers, Employees,
                    Shareholders, and Society by creating and meeting consumers needs.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="md:col-span-2">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-primary" />
                  <CardTitle>Sejarah Singkat</CardTitle>
                </div>
                <CardDescription>
                  Perjalanan OT Group dari 1948 hingga sekarang
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {otGroupTimeline.map((item) => (
                    <div key={item.year} className="relative overflow-hidden rounded-lg border p-3">
                      <Badge variant="outline" className="mb-2">
                        {item.year}
                      </Badge>
                      <p className="text-xs text-muted-foreground">{item.event}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="md:col-span-2">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-primary" />
                  <CardTitle>Brand Portfolio</CardTitle>
                </div>
                <CardDescription>
                  Merek-merek terkenal yang diproduksi oleh OT Group
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {otGroupBrands.map((brand) => (
                    <Badge key={brand} variant="secondary" className="px-3 py-1 text-sm">
                      {brand}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="md:col-span-2">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Heart className="h-5 w-5 text-primary" />
                  <CardTitle>Core Values</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                  {otGroupValues.map((value) => (
                    <div
                      key={value.name}
                      className="flex flex-col items-center text-center rounded-lg p-4 hover:bg-muted/50 transition-colors"
                    >
                      <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                        <value.icon className="h-5 w-5 text-primary" />
                      </div>
                      <p className="text-sm font-medium">{value.name}</p>
                      <p className="text-xs text-muted-foreground mt-1">{value.description}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="upa" className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-primary" />
                  <CardTitle>Tentang PT. Ultra Prima Abadi</CardTitle>
                </div>
                <CardDescription>
                  Unit bisnis pertama OT Group di kategori consumer goods
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex items-center gap-2 rounded-lg bg-muted/50 p-3">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">Didirikan</p>
                      <p className="text-sm font-medium">1976</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg bg-muted/50 p-3">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">Karyawan</p>
                      <p className="text-sm font-medium">1,351+</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg bg-muted/50 p-3">
                    <Globe className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">Website</p>
                      <p className="text-sm font-medium">ot.id</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg bg-muted/50 p-3">
                    <Award className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">Status</p>
                      <p className="text-sm font-medium">FMCG Manufacturing</p>
                    </div>
                  </div>
                </div>
                <Separator />
                <p className="text-sm text-muted-foreground">
                  PT. Ultra Prima Abadi adalah unit bisnis pertama OT Group di kategori consumer
                  goods sejak tahun 1976. Dengan lebih dari 45 tahun pengalaman, UPA telah
                  berkembang menjadi perusahaan manufaktur terkemuka dengan produk yang
                  didistribusikan ke seluruh Indonesia dan mancanegara.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Factory className="h-5 w-5 text-primary" />
                  <CardTitle>Lokasi Pabrik</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Badge variant="default">Pabrik Utama</Badge>
                  </div>
                  <p className="font-medium">Pandaan Factory</p>
                  <p className="text-sm text-muted-foreground">Pasuruan, East Java, Indonesia</p>
                  <p className="text-xs text-muted-foreground mt-2">
                    Fokus: Food & Beverage Manufacturing
                  </p>
                </div>
                <div className="rounded-lg border p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Badge variant="secondary">Kantor Pusat</Badge>
                  </div>
                  <p className="font-medium">Jakarta Office</p>
                  <p className="text-sm text-muted-foreground">
                    Jl. Daan Mogot KM 16, Semanan, Jakarta Barat 11850
                  </p>
                  <p className="text-xs text-muted-foreground mt-2">
                    Fokus: Headquarters & Distribution
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="md:col-span-2">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Package className="h-5 w-5 text-primary" />
                  <CardTitle>Kategori Produk</CardTitle>
                </div>
                <CardDescription>
                  Produk utama yang diproduksi oleh PT. Ultra Prima Abadi
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-3">
                  {upaProductCategories.map((cat) => (
                    <div
                      key={cat.category}
                      className="rounded-lg border p-4 hover:bg-muted/50 transition-colors"
                    >
                      <p className="font-medium mb-3">{cat.category}</p>
                      <div className="space-y-2">
                        <div>
                          <p className="text-xs text-muted-foreground">Produk:</p>
                          <p className="text-sm">{cat.products.join(", ")}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Brand:</p>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {cat.brands.map((brand) => (
                              <Badge key={brand} variant="outline" className="text-xs">
                                {brand}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="project" className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Code2 className="h-5 w-5 text-primary" />
                  <CardTitle>Tentang Project</CardTitle>
                </div>
                <CardDescription>
                  OT-UPA-Insight - IoT Monitoring & Control Portal
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-3 rounded-lg bg-muted/50 p-3">
                  <Badge variant="default">Version 0.1.0</Badge>
                  <span className="text-sm text-muted-foreground">Factory Ops</span>
                </div>
                <Separator />
                <div className="space-y-2">
                  <p className="text-sm font-medium">Department:</p>
                  <p className="text-sm text-muted-foreground">
                    Engineering (Project/R&D Division)
                  </p>
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-medium">Tujuan:</p>
                  <p className="text-sm text-muted-foreground">
                    Centralized monitoring and control system untuk equipment dan machinery di
                    Pandaan Factory. Memungkinkan real-time visibility, automated alerts, dan
                    data-driven decision making.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Target className="h-5 w-5 text-primary" />
                  <CardTitle>Latar Belakang</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border p-4">
                  <p className="text-sm font-medium mb-1">Tantangan</p>
                  <p className="text-sm text-muted-foreground">
                    Factory environments contain numerous machines requiring real-time monitoring,
                    performance tracking, and remote control capabilities.
                  </p>
                </div>
                <div className="rounded-lg border p-4">
                  <p className="text-sm font-medium mb-1">Solusi</p>
                  <p className="text-sm text-muted-foreground">
                    Web-based IoT portal yang menjadi central hub untuk semua factory monitoring
                    dan control operations.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="md:col-span-2">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Zap className="h-5 w-5 text-primary" />
                  <CardTitle>Fitur Utama</CardTitle>
                </div>
                <CardDescription>
                  Kemampuan utama yang tersedia di OT-UPA-Insight
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {projectFeatures.map((feature) => (
                    <div
                      key={feature.title}
                      className="rounded-lg border p-4 hover:border-primary/50 transition-colors"
                    >
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 mb-3">
                        <feature.icon className="h-5 w-5 text-primary" />
                      </div>
                      <p className="font-medium mb-1">{feature.title}</p>
                      <p className="text-xs text-muted-foreground">{feature.description}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Code2 className="h-5 w-5 text-primary" />
                  <CardTitle>Technology Stack</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <p className="text-sm font-medium mb-2">Frontend</p>
                  <div className="flex flex-wrap gap-1">
                    <Badge variant="secondary">Next.js 16</Badge>
                    <Badge variant="secondary">TypeScript</Badge>
                    <Badge variant="secondary">Tailwind CSS</Badge>
                    <Badge variant="secondary">Shadcn UI</Badge>
                    <Badge variant="secondary">Lucide React</Badge>
                  </div>
                </div>
                <div>
                  <p className="text-sm font-medium mb-2">Backend (Future)</p>
                  <div className="flex flex-wrap gap-1">
                    <Badge variant="outline">Node.js</Badge>
                    <Badge variant="outline">MQTT</Badge>
                    <Badge variant="outline">PostgreSQL</Badge>
                    <Badge variant="outline">Redis</Badge>
                  </div>
                </div>
                <div>
                  <p className="text-sm font-medium mb-2">Infrastructure</p>
                  <div className="flex flex-wrap gap-1">
                    <Badge variant="outline">pnpm</Badge>
                    <Badge variant="outline">ESLint</Badge>
                    <Badge variant="outline">Firebase Auth</Badge>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-primary" />
                  <CardTitle>Target Users</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {targetUsers.map((user) => (
                  <div key={user.role} className="flex items-start gap-3 rounded-lg p-2 hover:bg-muted/50">
                    <Badge variant="default" className="mt-0.5">
                      {user.role}
                    </Badge>
                    <p className="text-sm text-muted-foreground flex-1">{user.access}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
