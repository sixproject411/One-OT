import { WifiOff } from "lucide-react"

import { OfflineReloadButton } from "@/components/pwa/offline-reload-button"

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border bg-card p-6 text-center shadow-sm sm:p-8">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <WifiOff className="size-7" />
        </div>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">Internet terputus</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground sm:text-base">
          OT-UPA Insight perlu koneksi internet untuk memuat data produksi dan pemantauan terbaru.
        </p>
        <div className="mt-6">
          <OfflineReloadButton />
        </div>
      </section>
    </main>
  )
}
