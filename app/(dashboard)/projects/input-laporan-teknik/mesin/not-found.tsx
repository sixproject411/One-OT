import Link from "next/link"
import { FileSearch } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export default function NotFound() {
  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <Card className="mx-auto mt-16 max-w-2xl border-border/60">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <FileSearch className="h-6 w-6" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.4em] text-muted-foreground">
            Tidak ditemukan
          </p>
          <CardTitle className="text-2xl sm:text-3xl">Data mesin tidak tersedia</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          <p className="text-sm text-muted-foreground sm:text-base">
            Proyek input laporan teknik belum tersedia sehingga halaman data mesin tidak dapat dibuka.
          </p>
          <Button asChild>
            <Link href="/projects/input-laporan-teknik/riwayat-mesin">Kembali ke Riwayat Mesin</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
