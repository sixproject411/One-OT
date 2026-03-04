"use client"

import { useEffect, useMemo, useState } from "react"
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
  const [activeLineNumber, setActiveLineNumber] = useState<number | null>(null)
  const [lineSwitcherOpen, setLineSwitcherOpen] = useState(false)
  const [issueEditorOpen, setIssueEditorOpen] = useState(false)
  const [editingIssueId, setEditingIssueId] = useState<string | null>(null)

  useEffect(() => {
    if (values.lines.length === 0) {
      if (activeLineNumber !== null) setActiveLineNumber(null)
      return
    }
    if (activeLineNumber === null) {
      setActiveLineNumber(values.lines[0].lineNumber)
      return
    }
    const hasLine = values.lines.some((line) => line.lineNumber === activeLineNumber)
    if (!hasLine) setActiveLineNumber(values.lines[0].lineNumber)
  }, [activeLineNumber, values.lines])

  const activeLineIndex = useMemo(
    () => values.lines.findIndex((line) => line.lineNumber === activeLineNumber),
    [activeLineNumber, values.lines],
  )
  const activeLine = activeLineIndex >= 0 ? values.lines[activeLineIndex] : null
  const activeIssue = useMemo(
    () => activeLine?.issues.find((issue) => issue.id === editingIssueId) ?? null,
    [activeLine?.issues, editingIssueId],
  )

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

  const setLine = (lineId: string, updater: (line: DailyReportLine) => DailyReportLine) => {
    setValues((prev) => ({
      ...prev,
      lines: prev.lines.map((line) => (line.id === lineId ? updater(line) : line)),
    }))
  }

  const updateActiveIssue = (updater: (issue: DailyReportIssue) => DailyReportIssue) => {
    if (!activeLine || !activeIssue) return
    setLine(activeLine.id, (line) => ({
      ...line,
      issues: line.issues.map((issue) => (issue.id === activeIssue.id ? updater(issue) : issue)),
    }))
  }

  useEffect(() => {
    if (!issueEditorOpen) return
    if (!activeLine || !activeIssue) {
      setIssueEditorOpen(false)
      setEditingIssueId(null)
    }
  }, [activeIssue, activeLine, issueEditorOpen])

  useEffect(() => {
    if (values.lines.length === 0) return

    const nextLines = values.lines.map((line) => {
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

    const hasAnyLineChanged = nextLines.some((line, index) => line !== values.lines[index])
    if (!hasAnyLineChanged) return

    setValues((prev) => ({ ...prev, lines: nextLines }))
  }, [lineActiveMpCodesByLineNumber, setValues, values.lines])

  const handleAddIssue = () => {
    if (!activeLine) return
    const nextIssue = createIssueEntry()
    setLine(activeLine.id, (line) => ({ ...line, issues: [...line.issues, nextIssue] }))
    setEditingIssueId(nextIssue.id)
    setIssueEditorOpen(true)
  }

  const handleDeleteIssue = (issueId: string) => {
    if (!activeLine) return
    setLine(activeLine.id, (line) => ({ ...line, issues: line.issues.filter((issue) => issue.id !== issueId) }))
    if (editingIssueId === issueId) {
      setIssueEditorOpen(false)
      setEditingIssueId(null)
    }
  }

  const handleEditIssue = (issueId: string) => {
    setEditingIssueId(issueId)
    setIssueEditorOpen(true)
  }

  const handleIssueDragEnd = (event: DragEndEvent) => {
    if (!activeLine) return
    const { active, over } = event
    if (!over || active.id === over.id) return

    setLine(activeLine.id, (line) => {
      const oldIndex = line.issues.findIndex((issue) => issue.id === active.id)
      const newIndex = line.issues.findIndex((issue) => issue.id === over.id)
      if (oldIndex < 0 || newIndex < 0) return line
      return { ...line, issues: arrayMove(line.issues, oldIndex, newIndex) }
    })
  }

  const handleIssueCategoryChange = (nextCategory: IssueCategory) => {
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
  }

  const handleAddOvenStop = () => {
    updateActiveIssue((issue) => {
      if (issue.category !== "Oven") return issue
      return { ...issue, ovenStops: [...issue.ovenStops, createOvenStopEntry()] }
    })
  }

  const handleRemoveOvenStop = (stopId: string) => {
    updateActiveIssue((issue) => {
      if (issue.category !== "Oven") return issue
      return { ...issue, ovenStops: issue.ovenStops.filter((stop) => stop.id !== stopId) }
    })
  }

  const handleUpdateOvenStop = (stopId: string, updater: (stop: DailyReportOvenStop) => DailyReportOvenStop) => {
    updateActiveIssue((issue) => {
      if (issue.category !== "Oven") return issue
      return { ...issue, ovenStops: issue.ovenStops.map((stop) => (stop.id === stopId ? updater(stop) : stop)) }
    })
  }

  const handleLineSwitcherOpenChange = (open: boolean) => {
    setLineSwitcherOpen(open)
    if (!open) setLineSearch("")
  }

  const handleSelectLine = (lineNumber: number) => {
    setActiveLineNumber(lineNumber)
    handleLineSwitcherOpenChange(false)
  }

  const handlePrevLine = () => {
    if (activeLineIndex <= 0) return
    setActiveLineNumber(values.lines[activeLineIndex - 1].lineNumber)
  }

  const handleNextLine = () => {
    if (activeLineIndex < 0 || activeLineIndex >= values.lines.length - 1) return
    setActiveLineNumber(values.lines[activeLineIndex + 1].lineNumber)
  }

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
