"use client"

import { useEffect, useMemo, useState } from "react"
import { Save, Search } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { normalizeMpCodeList } from "@/features/production-flow/daily-report/data/config"

interface MpManagementLineOption {
  lineNumber: number
  lineName: string
}

interface MpManagementProps {
  masterMpCodes: string[]
  lineOptions: MpManagementLineOption[]
  lineMpCodesByLineNumber: Record<string, string[]>
  onSaveLineMpCodes: (nextLineMpCodesByLineNumber: Record<string, string[]>) => Promise<{ error: string | null }>
}

function normalizeMapForSignature(map: Record<string, string[]>): string {
  const normalizedEntries = Object.entries(map)
    .filter(([lineNumber]) => Number(lineNumber) > 0)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([lineNumber, codes]) => [lineNumber, normalizeMpCodeList(codes)] as const)
  return JSON.stringify(normalizedEntries)
}

export function MpManagement({
  masterMpCodes,
  lineOptions,
  lineMpCodesByLineNumber,
  onSaveLineMpCodes,
}: MpManagementProps) {
  const [selectedLineNumber, setSelectedLineNumber] = useState<number>(lineOptions[0]?.lineNumber ?? 0)
  const [search, setSearch] = useState("")
  const [draftMap, setDraftMap] = useState<Record<string, string[]>>(lineMpCodesByLineNumber)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (lineOptions.length === 0) {
      setSelectedLineNumber(0)
      return
    }

    if (!lineOptions.some((line) => line.lineNumber === selectedLineNumber)) {
      setSelectedLineNumber(lineOptions[0].lineNumber)
    }
  }, [lineOptions, selectedLineNumber])

  useEffect(() => {
    setDraftMap(lineMpCodesByLineNumber)
  }, [lineMpCodesByLineNumber])

  const baselineSignature = useMemo(
    () => normalizeMapForSignature(lineMpCodesByLineNumber),
    [lineMpCodesByLineNumber],
  )
  const draftSignature = useMemo(() => normalizeMapForSignature(draftMap), [draftMap])
  const isDirty = baselineSignature !== draftSignature

  const selectedLineKey = String(selectedLineNumber)
  const selectedLineMpCodes = useMemo(
    () => normalizeMpCodeList(draftMap[selectedLineKey] ?? []),
    [draftMap, selectedLineKey],
  )

  const filteredMasterMpCodes = useMemo(() => {
    const query = search.trim().toUpperCase()
    if (!query) return masterMpCodes
    return masterMpCodes.filter((code) => code.includes(query))
  }, [masterMpCodes, search])

  const lineSummary = useMemo(() => {
    return lineOptions.map((line) => {
      const count = normalizeMpCodeList(draftMap[String(line.lineNumber)] ?? []).length
      return { ...line, count }
    })
  }, [draftMap, lineOptions])

  const handleToggleMpCode = (mpCode: string) => {
    if (selectedLineNumber <= 0) return
    const lineKey = String(selectedLineNumber)

    setDraftMap((prev) => {
      const current = normalizeMpCodeList(prev[lineKey] ?? [])
      const alreadySelected = current.includes(mpCode)
      const nextLineCodes = alreadySelected
        ? current.filter((item) => item !== mpCode)
        : normalizeMpCodeList([...current, mpCode])
      return {
        ...prev,
        [lineKey]: nextLineCodes,
      }
    })
  }

  const handleSelectAll = () => {
    if (selectedLineNumber <= 0) return
    const lineKey = String(selectedLineNumber)
    setDraftMap((prev) => ({
      ...prev,
      [lineKey]: masterMpCodes,
    }))
  }

  const handleClear = () => {
    if (selectedLineNumber <= 0) return
    const lineKey = String(selectedLineNumber)
    setDraftMap((prev) => ({
      ...prev,
      [lineKey]: [],
    }))
  }

  const handleSave = async () => {
    setSaving(true)
    const result = await onSaveLineMpCodes(draftMap)
    if (result.error) {
      setSaving(false)
      return
    }
    setSaving(false)
  }

  return (
    <Card className="py-4 sm:py-6">
      <CardHeader className="px-4 sm:px-6">
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <span>MP Management</span>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{masterMpCodes.length} MP master</Badge>
            <Badge variant="secondary">{lineOptions.length} LINE</Badge>
          </div>
        </CardTitle>
        <CardDescription>
          Atur MP aktif per LINE dari tab ini. Jika sebuah LINE belum disetting, maka default-nya kosong.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3 px-4 sm:space-y-4 sm:px-6">
        <Alert>
          <AlertTitle>Single Source of Truth</AlertTitle>
          <AlertDescription>
            Daftar MP code berasal dari Master Data Mesin. Di sini kamu hanya memilih MP mana yang aktif untuk tiap LINE.
          </AlertDescription>
        </Alert>

        <div className="grid gap-3 sm:gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
          <div className="space-y-3">
            <div className="space-y-2">
              <label className="text-sm font-medium">Pilih LINE</label>
              <Select
                value={selectedLineNumber > 0 ? String(selectedLineNumber) : ""}
                onValueChange={(value) => setSelectedLineNumber(Number(value))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih LINE" />
                </SelectTrigger>
                <SelectContent>
                  {lineSummary.map((line) => (
                    <SelectItem key={line.lineNumber} value={String(line.lineNumber)}>
                      LINE {String(line.lineNumber).padStart(2, "0")} - {line.lineName} ({line.count})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="hidden rounded-md border p-2 lg:block">
              <ScrollArea className="h-[360px]">
                <div className="space-y-1">
                  {lineSummary.map((line) => {
                    const isActive = line.lineNumber === selectedLineNumber
                    return (
                      <button
                        key={`line-${line.lineNumber}`}
                        type="button"
                        className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm transition ${
                          isActive ? "bg-secondary text-secondary-foreground" : "hover:bg-muted"
                        }`}
                        onClick={() => setSelectedLineNumber(line.lineNumber)}
                      >
                        <span>
                          LINE {String(line.lineNumber).padStart(2, "0")} - {line.lineName}
                        </span>
                        <Badge variant="outline" className="ml-2 text-xs">
                          {line.count}
                        </Badge>
                      </button>
                    )
                  })}
                </div>
              </ScrollArea>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <p className="text-sm font-medium">
                MP aktif LINE {selectedLineNumber > 0 ? String(selectedLineNumber).padStart(2, "0") : "--"}
              </p>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                <Button type="button" variant="outline" size="sm" className="w-full sm:w-auto" onClick={handleSelectAll} disabled={selectedLineNumber <= 0 || masterMpCodes.length === 0}>
                  Pilih Semua
                </Button>
                <Button type="button" variant="outline" size="sm" className="w-full sm:w-auto" onClick={handleClear} disabled={selectedLineNumber <= 0 || selectedLineMpCodes.length === 0}>
                  Kosongkan
                </Button>
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari MP code"
                className="pl-8"
              />
            </div>

            <ScrollArea className="h-[320px] rounded-md border p-2 sm:h-[360px] sm:p-3">
              {filteredMasterMpCodes.length > 0 ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                  {filteredMasterMpCodes.map((mpCode) => {
                    const selected = selectedLineMpCodes.includes(mpCode)
                    return (
                      <Button
                        key={`mp-${selectedLineNumber}-${mpCode}`}
                        type="button"
                        variant={selected ? "secondary" : "outline"}
                        size="sm"
                        className="font-mono tabular-nums"
                        onClick={() => handleToggleMpCode(mpCode)}
                        disabled={selectedLineNumber <= 0}
                      >
                        {mpCode}
                      </Button>
                    )
                  })}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Tidak ada MP code yang cocok.</p>
              )}
            </ScrollArea>

            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                {selectedLineMpCodes.length > 0 ? (
                  selectedLineMpCodes.map((mpCode) => (
                    <Badge key={`selected-${selectedLineNumber}-${mpCode}`} variant="outline" className="font-mono tabular-nums">
                      {mpCode}
                    </Badge>
                  ))
                ) : (
                  <p className="text-xs text-muted-foreground">Belum ada MP aktif untuk LINE ini.</p>
                )}
              </div>
              <Button type="button" className="w-full sm:w-auto" onClick={() => void handleSave()} disabled={!isDirty || saving}>
                <Save className="mr-2 h-4 w-4" />
                {saving ? "Menyimpan..." : "Simpan Setting MP"}
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
