"use client"

import { useEffect, useState } from "react"

import { subscribeMachines } from "../data/machines-firestore"
import { subscribeReports } from "../data/reports-firestore"
import type { LaporanTeknik, Machine } from "../model/types"

export function useLaporanTeknik() {
  const [reports, setReports] = useState<LaporanTeknik[]>([])
  const [machines, setMachines] = useState<Machine[]>([])
  const [loadingReports, setLoadingReports] = useState(true)
  const [loadingMachines, setLoadingMachines] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const unsubscribeReports = subscribeReports(
      (data) => {
        setReports(data)
        setLoadingReports(false)
      },
      (snapshotError) => {
        setError(snapshotError.message)
        setLoadingReports(false)
      }
    )

    const unsubscribeMachines = subscribeMachines(
      (data) => {
        setMachines(data)
        setLoadingMachines(false)
      },
      (snapshotError) => {
        setError(snapshotError.message)
        setLoadingMachines(false)
      }
    )

    return () => {
      unsubscribeReports()
      unsubscribeMachines()
    }
  }, [])

  return {
    reports,
    machines,
    loading: loadingReports || loadingMachines,
    error,
  }
}
