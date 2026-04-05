"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core"
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable"

import {
  padLineNumber,
} from "@/features/production-flow/daily-report/ui/daily-report-utils"
import { normalizeMpCodeList } from "@/features/production-flow/daily-report/data/config"
import type {
  DailyReportIssue,
  DailyReportLine,
  DailyReportOvenStop,
  DailyReportValues,
  IssueCategory,
} from "@/features/production-flow/daily-report/model/schema"
import { createIssueEntry, createOvenStopEntry } from "@/features/production-flow/daily-report/model/schema"

interface UseDailyReportLineIssueStateParams {
  values: DailyReportValues
  setValues: React.Dispatch<React.SetStateAction<DailyReportValues>>
  lineNameMap: Map<number, string>
  lineSearch: string
  setLineSearch: (value: string) => void
  lineActiveMpCodesByLineNumber: Record<string, string[]>
}

export function useDailyReportLineIssueState({
  values,
  setValues,
  lineNameMap,
  lineSearch,
  setLineSearch,
  lineActiveMpCodesByLineNumber,
}: UseDailyReportLineIssueStateParams) {
  const [activeLineNumberPref, setActiveLineNumberPref] = useState<number | null>(null)
  const [lineSwitcherOpen, setLineSwitcherOpen] = useState(false)
  const [editingIssueId, setEditingIssueId] = useState<string | null>(null)

  const activeLineNumber = useMemo(() => {
    if (values.lines.length === 0) return null
    if (activeLineNumberPref === null) return values.lines[0].lineNumber
    const hasLine = values.lines.some((line) => line.lineNumber === activeLineNumberPref)
    return hasLine ? activeLineNumberPref : values.lines[0].lineNumber
  }, [activeLineNumberPref, values.lines])

  const activeLineIndex = useMemo(
    () => values.lines.findIndex((line) => line.lineNumber === activeLineNumber),
    [activeLineNumber, values.lines],
  )
  const activeLine = activeLineIndex >= 0 ? values.lines[activeLineIndex] : null
  const activeIssue = useMemo(
    () => activeLine?.issues.find((issue) => issue.id === editingIssueId) ?? null,
    [activeLine?.issues, editingIssueId],
  )
  const issueEditorOpen = Boolean(editingIssueId && activeLine && activeIssue)

  const issueMpCodeOptions = useMemo(() => {
    if (!activeLine) return []
    return lineActiveMpCodesByLineNumber[String(activeLine.lineNumber)] ?? []
  }, [activeLine, lineActiveMpCodesByLineNumber])

  const issueSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const filteredLines = useMemo(() => {
    const query = lineSearch.trim().toLowerCase()
    if (!query) return values.lines
    return values.lines.filter((line) => {
      const lineName = lineNameMap.get(line.lineNumber) ?? ""
      return padLineNumber(line.lineNumber).includes(query) || lineName.toLowerCase().includes(query)
    })
  }, [lineNameMap, lineSearch, values.lines])

  const setLine = useCallback((lineId: string, updater: (line: DailyReportLine) => DailyReportLine) => {
    setValues((prev) => ({
      ...prev,
      lines: prev.lines.map((line) => (line.id === lineId ? updater(line) : line)),
    }))
  }, [setValues])

  const updateActiveIssue = useCallback((updater: (issue: DailyReportIssue) => DailyReportIssue) => {
    if (!activeLine || !activeIssue) return
    setValues((prev) => ({
      ...prev,
      lines: prev.lines.map((line) =>
        line.id === activeLine.id
          ? { ...line, issues: line.issues.map((issue) => (issue.id === activeIssue.id ? updater(issue) : issue)) }
          : line,
      ),
    }))
  }, [activeLine, activeIssue, setValues])

  // Track last-applied MP codes config to avoid re-running sync when only values.lines changes
  // (i.e. prevent the effect from triggering itself in a cycle)
  const appliedMpCodesRef = useRef<Record<string, string[]> | null>(null)

  useEffect(() => {
    // Only sync when the MP codes config itself has changed — not on every values.lines update
    if (appliedMpCodesRef.current === lineActiveMpCodesByLineNumber) return
    appliedMpCodesRef.current = lineActiveMpCodesByLineNumber

    setValues((prev) => {
      if (prev.lines.length === 0) return prev

      const nextLines = prev.lines.map((line) => {
        const allowedMpCodes = lineActiveMpCodesByLineNumber[String(line.lineNumber)] ?? []
        const allowedSet = new Set(allowedMpCodes)

        const normalizedCurrentMpCodes = normalizeMpCodeList(line.mpCodes)
        const hasMpCodesChanged =
          normalizedCurrentMpCodes.length !== allowedMpCodes.length ||
          normalizedCurrentMpCodes.some((code, index) => code !== allowedMpCodes[index])

        let issuesChanged = false
        const nextIssues = line.issues.map((issue) => {
          if (issue.category !== "MP") return issue
          if (!issue.mpCode || allowedSet.has(issue.mpCode)) return issue
          issuesChanged = true
          return { ...issue, mpCode: "" }
        })

        if (!hasMpCodesChanged && !issuesChanged) return line
        return { ...line, mpCodes: allowedMpCodes, issues: nextIssues }
      })

      const hasAnyLineChanged = nextLines.some((line, index) => line !== prev.lines[index])
      if (!hasAnyLineChanged) return prev

      return { ...prev, lines: nextLines }
    })
  }, [lineActiveMpCodesByLineNumber, setValues])

  const handleAddIssue = useCallback(() => {
    if (!activeLine) return
    const nextIssue = createIssueEntry()
    setLine(activeLine.id, (line) => ({ ...line, issues: [...line.issues, nextIssue] }))
    setEditingIssueId(nextIssue.id)
  }, [activeLine, setLine])

  const handleDeleteIssue = useCallback((issueId: string) => {
    if (!activeLine) return
    setLine(activeLine.id, (line) => ({ ...line, issues: line.issues.filter((issue) => issue.id !== issueId) }))
    setEditingIssueId((prev) => (prev === issueId ? null : prev))
  }, [activeLine, setLine])

  const handleEditIssue = useCallback((issueId: string) => {
    setEditingIssueId(issueId)
  }, [])

  const setIssueEditorOpen = useCallback((open: boolean) => {
    if (!open) {
      setEditingIssueId(null)
    }
  }, [])

  const setActiveLineNumber = useCallback((lineNumber: number | null) => {
    setActiveLineNumberPref(lineNumber)
  }, [])

  const handleIssueDragEnd = useCallback((event: DragEndEvent) => {
    if (!activeLine) return
    const { active, over } = event
    if (!over || active.id === over.id) return

    setLine(activeLine.id, (line) => {
      const oldIndex = line.issues.findIndex((issue) => issue.id === active.id)
      const newIndex = line.issues.findIndex((issue) => issue.id === over.id)
      if (oldIndex < 0 || newIndex < 0) return line
      return { ...line, issues: arrayMove(line.issues, oldIndex, newIndex) }
    })
  }, [activeLine, setLine])

  const handleIssueCategoryChange = useCallback((nextCategory: IssueCategory) => {
    updateActiveIssue((issue) => {
      if (nextCategory === issue.category) return issue
      if (nextCategory === "Oven") {
        return {
          ...issue,
          category: "Oven",
          mpCode: "",
          ovenStops: issue.ovenStops.length > 0 ? issue.ovenStops : [createOvenStopEntry()],
          ovenTextStart: issue.ovenTextStart,
          ovenTextEnd: issue.ovenTextEnd || issue.text,
          text: "",
        }
      }
      return {
        ...issue,
        category: nextCategory,
        mpCode: nextCategory === "MP" ? issue.mpCode : "",
        ovenStops: [],
        ovenTextStart: "",
        ovenTextEnd: "",
        text: issue.text || issue.ovenTextEnd,
      }
    })
  }, [updateActiveIssue])

  const handleAddOvenStop = useCallback(() => {
    updateActiveIssue((issue) => {
      if (issue.category !== "Oven") return issue
      return { ...issue, ovenStops: [...issue.ovenStops, createOvenStopEntry()] }
    })
  }, [updateActiveIssue])

  const handleRemoveOvenStop = useCallback((stopId: string) => {
    updateActiveIssue((issue) => {
      if (issue.category !== "Oven") return issue
      return { ...issue, ovenStops: issue.ovenStops.filter((stop) => stop.id !== stopId) }
    })
  }, [updateActiveIssue])

  const handleUpdateOvenStop = useCallback((stopId: string, updater: (stop: DailyReportOvenStop) => DailyReportOvenStop) => {
    updateActiveIssue((issue) => {
      if (issue.category !== "Oven") return issue
      return { ...issue, ovenStops: issue.ovenStops.map((stop) => (stop.id === stopId ? updater(stop) : stop)) }
    })
  }, [updateActiveIssue])

  const handleLineSwitcherOpenChange = useCallback((open: boolean) => {
    setLineSwitcherOpen(open)
    if (!open) setLineSearch("")
  }, [setLineSearch])

  const handleSelectLine = useCallback((lineNumber: number) => {
    setActiveLineNumberPref(lineNumber)
    setLineSwitcherOpen(false)
    setLineSearch("")
  }, [setLineSearch])

  const handlePrevLine = useCallback(() => {
    if (activeLineIndex <= 0) return
    setActiveLineNumberPref(values.lines[activeLineIndex - 1].lineNumber)
  }, [activeLineIndex, values.lines])

  const handleNextLine = useCallback(() => {
    if (activeLineIndex < 0 || activeLineIndex >= values.lines.length - 1) return
    setActiveLineNumberPref(values.lines[activeLineIndex + 1].lineNumber)
  }, [activeLineIndex, values.lines])

  return {
    activeLineNumber,
    setActiveLineNumber,
    lineSwitcherOpen,
    issueEditorOpen,
    setIssueEditorOpen,
    activeLineIndex,
    activeLine,
    activeIssue,
    issueMpCodeOptions,
    issueSensors,
    filteredLines,
    setLine,
    updateActiveIssue,
    handleAddIssue,
    handleDeleteIssue,
    handleEditIssue,
    handleIssueDragEnd,
    handleIssueCategoryChange,
    handleAddOvenStop,
    handleRemoveOvenStop,
    handleUpdateOvenStop,
    handleLineSwitcherOpenChange,
    handleSelectLine,
    handlePrevLine,
    handleNextLine,
  }
}
