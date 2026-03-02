"use client"

import { useMemo } from "react"
import { Link2 } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ScrollArea } from "@/components/ui/scroll-area"
import { normalizeMpCodeList } from "@/features/production-flow/daily-report/data/config"
import { useMasterMesins } from "@/features/production-flow/hooks/use-master-mesins"

interface MpManagementProps {
  projectId: string
}

export function MpManagement({ projectId }: MpManagementProps) {
  const { activeMesins, loading, error } = useMasterMesins(projectId)

  const mpCodes = useMemo(
    () => normalizeMpCodeList(activeMesins.map((mesin) => mesin.mesinCode)),
    [activeMesins],
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <span>MP Management</span>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{mpCodes.length} MP code</Badge>
            <Badge variant="secondary">{activeMesins.length} mesin aktif</Badge>
          </div>
        </CardTitle>
        <CardDescription>
          MP code di Daily Report otomatis mengikuti Master Data Mesin (kode mesin format MP00).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert>
          <Link2 className="h-4 w-4" />
          <AlertTitle>Sumber Data Tunggal</AlertTitle>
          <AlertDescription>
            Tambah/ubah/hapus MP code dari tab Master Data Mesin. Tab ini hanya menampilkan hasil sinkronisasi.
          </AlertDescription>
        </Alert>

        {loading ? (
          <p className="text-sm text-muted-foreground">Memuat MP code dari Master Data Mesin...</p>
        ) : null}

        {error ? (
          <Alert variant="destructive">
            <AlertTitle>Gagal memuat MP code</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {!loading && !error ? (
          <div className="space-y-2">
            <p className="text-sm font-medium">Daftar MP code dari Master Mesin</p>
            <ScrollArea className="max-h-[55vh] rounded-md border p-3 sm:max-h-[420px]">
              {mpCodes.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {mpCodes.map((mpCode) => (
                    <Badge key={mpCode} variant="outline" className="font-mono tabular-nums">
                      {mpCode}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Belum ada kode mesin aktif dengan format MP00 di Master Data Mesin.
                </p>
              )}
            </ScrollArea>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
