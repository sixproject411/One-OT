Option Explicit

Private Const RATE_TOLERANCE As Double = 0.001
Private Const STDOUT_TOLERANCE As Double = 2
Private Const GOODKG_TOLERANCE As Double = 0.5
Private Const DESC_MATCH_THRESHOLD As Double = 0.72
Private Const DESC_MATCH_MARGIN As Double = 0.08

' Entry vs Reports: compare Calendar Time by (Tanggal+Line+Shift+Regu)
Public Sub RefreshCompareCalendarTime()
    Dim basePath As String
    basePath = ThisWorkbook.Path

    ' Assumption: OEE-Pivot.xlsm is in the same folder as the source files.
    Dim entryPath As String
    Dim reportsPath As String
    entryPath = basePath & Application.PathSeparator & _
        "2. OEE & EPE Report - UPA - WF - Analysis Format Februari 2026 Pandaan Rev2.xlsx"
    reportsPath = basePath & Application.PathSeparator & "Reports.xls"

    If Dir(entryPath) = "" Then
        MsgBox "File Entry tidak ditemukan:" & vbCrLf & entryPath, vbCritical
        Exit Sub
    End If

    If Dir(reportsPath) = "" Then
        MsgBox "File Reports tidak ditemukan:" & vbCrLf & reportsPath, vbCritical
        Exit Sub
    End If

    On Error GoTo ErrHandler

    Application.ScreenUpdating = False
    Application.DisplayAlerts = False
    Application.EnableEvents = False

    Dim wbEntry As Workbook, wbReports As Workbook
    Set wbEntry = Workbooks.Open(Filename:=entryPath, ReadOnly:=True)
    Set wbReports = Workbooks.Open(Filename:=reportsPath, ReadOnly:=True)

    Dim dictEntry As Object, dictReports As Object
    Set dictEntry = CreateObject("Scripting.Dictionary")
    Set dictReports = CreateObject("Scripting.Dictionary")

    LoadEntryAgg wbEntry, dictEntry
    LoadReportsAgg wbReports, dictReports

    WriteCompareGroup dictEntry, dictReports
    BuildDiffSheetFromCompare
    SplitCompareToLineSheets
    ApplyDifferenceHighlightingAll

    MsgBox "Compare (group-level) selesai dibuat di sheet: Compare", vbInformation

CleanUp:
    On Error Resume Next
    If Not wbEntry Is Nothing Then wbEntry.Close SaveChanges:=False
    If Not wbReports Is Nothing Then wbReports.Close SaveChanges:=False

    Application.EnableEvents = True
    Application.DisplayAlerts = True
    Application.ScreenUpdating = True
    On Error GoTo 0
    Exit Sub

ErrHandler:
    MsgBox "Terjadi error: " & Err.Description, vbCritical
    Resume CleanUp
End Sub

' -----------------------------
' Load + aggregate Entry
' -----------------------------
Public Sub LoadEntryAgg(ByVal wb As Workbook, ByVal dict As Object)
    Dim ws As Worksheet
    Set ws = GetWorksheetByAliases(wb, Array("Entry"))
    If ws Is Nothing Then
        Err.Raise vbObjectError + 1100, , _
            "Entry sheet tidak ditemukan di workbook: " & wb.FullName & vbCrLf & _
            "Daftar sheet: " & SheetNamesAsCsv(wb)
    End If

    Const HEADER_ROW As Long = 4 ' 1-based row number in the sheet
    Dim colTanggal As Long, colLine As Long, colShift As Long, colRegu As Long, colCal As Long
    Dim colItem As Long, colDesc As Long
    Dim colAR As Long, colPR As Long, colQR As Long, colOEE As Long
    Dim colNoOrder As Long, colBreakTime As Long, colMaintenance As Long, colTrial As Long
    Dim colScheduleLoss As Long, colPlannedDT As Long, colUnplannedDT As Long
    Dim colStandardOutput As Long, colGoodKg As Long

    colTanggal = FindHeaderColumn(ws, HEADER_ROW, "Tanggal")
    colLine = FindHeaderColumn(ws, HEADER_ROW, "Line")
    colShift = FindHeaderColumn(ws, HEADER_ROW, "Shift")
    colRegu = FindHeaderColumn(ws, HEADER_ROW, "Regu")
    colCal = FindHeaderColumn(ws, HEADER_ROW, "Calendar Time")
    colItem = FindHeaderColumn(ws, HEADER_ROW, "Item No.")
    colDesc = FindHeaderColumn(ws, HEADER_ROW, "Description")
    colAR = FindHeaderColumn(ws, HEADER_ROW, "Availability Rate")
    colPR = FindHeaderColumn(ws, HEADER_ROW, "Performance Rate")
    colQR = FindHeaderColumn(ws, HEADER_ROW, "Quality Rate")
    colOEE = FindHeaderColumn(ws, HEADER_ROW, "OEE")
    colNoOrder = FindHeaderColumnAny(ws, HEADER_ROW, Array("No Order"))
    colBreakTime = FindHeaderColumnAny(ws, HEADER_ROW, Array("Break time", "Break Time"))
    colMaintenance = FindHeaderColumnAny(ws, HEADER_ROW, Array("Mainte nance / Overhaul", "Maintenance / Overhaul"))
    colTrial = FindHeaderColumnAny(ws, HEADER_ROW, Array("Trial"))
    colScheduleLoss = FindHeaderColumnAny(ws, HEADER_ROW, Array("Schedule Loss"))
    colPlannedDT = FindHeaderColumnAny(ws, HEADER_ROW, Array("Planned Downtime"))
    colUnplannedDT = FindHeaderColumnAny(ws, HEADER_ROW, Array("Unplanned Downtime"))
    colStandardOutput = FindHeaderColumnAny(ws, HEADER_ROW, Array("Standard Ouput", "Standard Output"))
    colGoodKg = FindGoodOutputKgColumn(ws, HEADER_ROW, HEADER_ROW - 1)

    If colTanggal = 0 Or colLine = 0 Or colShift = 0 Or colRegu = 0 Or colCal = 0 Then
        Err.Raise vbObjectError + 1000, , "Entry: header kolom tidak lengkap (Tanggal/Line/Shift/Regu/Calendar Time)."
    End If

    Dim lastRow As Long
    lastRow = ws.Cells(ws.Rows.Count, colTanggal).End(xlUp).Row
    If lastRow < HEADER_ROW + 1 Then Exit Sub

    Dim r As Long
    For r = HEADER_ROW + 1 To lastRow
        Dim dateKey As String, lineKey As String, shiftKey As String, reguKey As String
        dateKey = ToDateKey(ws.Cells(r, colTanggal).Value2)
        lineKey = NormalizeLineEntry(ws.Cells(r, colLine).Value2)
        shiftKey = NormalizeShiftEntry(ws.Cells(r, colShift).Value2)
        reguKey = NormalizeReguEntry(ws.Cells(r, colRegu).Value2)

        If Len(dateKey) = 0 Or Len(lineKey) = 0 Or Len(shiftKey) = 0 Or Len(reguKey) = 0 Then
            GoTo NextRow
        End If

        Dim key As String
        key = dateKey & "|" & lineKey & "|" & shiftKey & "|" & reguKey

        Dim cal As Variant, itemVal As String, descVal As String
        cal = ws.Cells(r, colCal).Value2
        itemVal = ""
        descVal = ""
        If colItem > 0 Then itemVal = CleanEntityValue(ws.Cells(r, colItem).Value2)
        If colDesc > 0 Then descVal = CleanEntityValue(ws.Cells(r, colDesc).Value2)

        AddAgg dict, key, cal, itemVal, descVal, _
            GetCellValueOrEmpty(ws, r, colAR), _
            GetCellValueOrEmpty(ws, r, colPR), _
            GetCellValueOrEmpty(ws, r, colQR), _
            GetCellValueOrEmpty(ws, r, colOEE), _
            GetCellValueOrEmpty(ws, r, colNoOrder), _
            GetCellValueOrEmpty(ws, r, colBreakTime), _
            GetCellValueOrEmpty(ws, r, colMaintenance), _
            GetCellValueOrEmpty(ws, r, colTrial), _
            GetCellValueOrEmpty(ws, r, colScheduleLoss), _
            GetCellValueOrEmpty(ws, r, colPlannedDT), _
            GetCellValueOrEmpty(ws, r, colUnplannedDT), _
            GetCellValueOrEmpty(ws, r, colStandardOutput), _
            GetCellValueOrEmpty(ws, r, colGoodKg), _
            "entry"

NextRow:
    Next r
End Sub

' -----------------------------
' Load + aggregate Reports
' -----------------------------
Public Sub LoadReportsAgg(ByVal wb As Workbook, ByVal dict As Object)
    Dim ws As Worksheet
    Set ws = GetWorksheetByAliases(wb, Array("Sheet1", "Reports", "Report"))
    If ws Is Nothing Then
        Err.Raise vbObjectError + 1101, , _
            "Sheet Reports tidak ditemukan di workbook: " & wb.FullName & vbCrLf & _
            "Daftar sheet: " & SheetNamesAsCsv(wb)
    End If

    Const HEADER_ROW As Long = 1
    Dim colTrxTgl As Long, colKodeMesin As Long, colNamaShift As Long, colKodeShift As Long, colRegu As Long, colCal As Long
    Dim colItem As Long, colDesc As Long
    Dim colAR As Long, colPR As Long, colQR As Long, colOEE As Long
    Dim colNoOrder As Long, colBreakTime As Long, colMaintenance As Long, colTrial As Long
    Dim colScheduleLoss As Long, colPlannedDT As Long, colUnplannedDT As Long
    Dim colStandardOutput As Long, colGoodKg As Long

    colTrxTgl = FindHeaderColumn(ws, HEADER_ROW, "TrxTgl")
    colKodeMesin = FindHeaderColumn(ws, HEADER_ROW, "KodeMesin")
    colNamaShift = FindHeaderColumn(ws, HEADER_ROW, "NamaShift")
    colKodeShift = FindHeaderColumn(ws, HEADER_ROW, "KodeShift")
    colRegu = FindHeaderColumn(ws, HEADER_ROW, "Regu")
    colCal = FindHeaderColumn(ws, HEADER_ROW, "CalendarTime")
    colItem = FindHeaderColumn(ws, HEADER_ROW, "KodeItem")
    colDesc = FindHeaderColumn(ws, HEADER_ROW, "DescrItem")
    colAR = FindHeaderColumn(ws, HEADER_ROW, "AR")
    colPR = FindHeaderColumn(ws, HEADER_ROW, "PR")
    colQR = FindHeaderColumn(ws, HEADER_ROW, "QR")
    colOEE = FindHeaderColumn(ws, HEADER_ROW, "OEE")
    colNoOrder = FindHeaderColumnAny(ws, HEADER_ROW, Array("[Tidak Ada Order]"))
    colBreakTime = FindHeaderColumnAny(ws, HEADER_ROW, Array("[Istirahat]"))
    colMaintenance = FindHeaderColumnAny(ws, HEADER_ROW, Array("[Maintenance]"))
    colTrial = FindHeaderColumnAny(ws, HEADER_ROW, Array("[Trial]"))
    colScheduleLoss = FindHeaderColumnAny(ws, HEADER_ROW, Array("TotalScheduleLoss"))
    colPlannedDT = FindHeaderColumnAny(ws, HEADER_ROW, Array("TotalPlannedDT"))
    colUnplannedDT = FindHeaderColumnAny(ws, HEADER_ROW, Array("TotalUnplannedDT"))
    colStandardOutput = FindHeaderColumnAny(ws, HEADER_ROW, Array("StandardOutput"))
    colGoodKg = FindHeaderColumnAny(ws, HEADER_ROW, Array("TotalGoodQty"))

    If colTrxTgl = 0 Or colKodeMesin = 0 Or colRegu = 0 Or colCal = 0 Then
        Err.Raise vbObjectError + 1001, , "Reports: header kolom tidak lengkap (TrxTgl/KodeMesin/Regu/CalendarTime)."
    End If

    Dim lastRow As Long
    lastRow = ws.Cells(ws.Rows.Count, colTrxTgl).End(xlUp).Row
    If lastRow < HEADER_ROW + 1 Then Exit Sub

    Dim r As Long
    For r = HEADER_ROW + 1 To lastRow
        Dim dateKey As String, lineKey As String, shiftKey As String, reguKey As String
        dateKey = ToDateKey(ws.Cells(r, colTrxTgl).Value2)
        lineKey = NormalizeLineFromKodeMesin(ws.Cells(r, colKodeMesin).Value2)

        Dim namaShiftVal As Variant, kodeShiftVal As Variant
        If colNamaShift > 0 Then namaShiftVal = ws.Cells(r, colNamaShift).Value2 Else namaShiftVal = vbNullString
        If colKodeShift > 0 Then kodeShiftVal = ws.Cells(r, colKodeShift).Value2 Else kodeShiftVal = vbNullString
        shiftKey = NormalizeShiftReports(namaShiftVal, kodeShiftVal)

        reguKey = NormalizeReguReports(ws.Cells(r, colRegu).Value2)

        If Len(dateKey) = 0 Or Len(lineKey) = 0 Or Len(shiftKey) = 0 Or Len(reguKey) = 0 Then
            GoTo NextRow
        End If

        Dim key As String
        key = dateKey & "|" & lineKey & "|" & shiftKey & "|" & reguKey

        Dim cal As Variant, itemVal As String, descVal As String
        cal = ws.Cells(r, colCal).Value2
        itemVal = ""
        descVal = ""
        If colItem > 0 Then itemVal = CleanEntityValue(ws.Cells(r, colItem).Value2)
        If colDesc > 0 Then descVal = CleanEntityValue(ws.Cells(r, colDesc).Value2)

        AddAgg dict, key, cal, itemVal, descVal, _
            GetCellValueOrEmpty(ws, r, colAR), _
            GetCellValueOrEmpty(ws, r, colPR), _
            GetCellValueOrEmpty(ws, r, colQR), _
            GetCellValueOrEmpty(ws, r, colOEE), _
            GetCellValueOrEmpty(ws, r, colNoOrder), _
            GetCellValueOrEmpty(ws, r, colBreakTime), _
            GetCellValueOrEmpty(ws, r, colMaintenance), _
            GetCellValueOrEmpty(ws, r, colTrial), _
            GetCellValueOrEmpty(ws, r, colScheduleLoss), _
            GetCellValueOrEmpty(ws, r, colPlannedDT), _
            GetCellValueOrEmpty(ws, r, colUnplannedDT), _
            GetCellValueOrEmpty(ws, r, colStandardOutput), _
            GetCellValueOrEmpty(ws, r, colGoodKg), _
            "reports"

NextRow:
    Next r
End Sub

' -----------------------------
' Aggregation model (group + item split)
' dict(groupKey) = groupRec dictionary:
'   - "calSet"  : distinct calendar values for the group
'   - "calSum"  : sum calendar values for the group
'   - "itemMap" : dictionary(itemKey -> itemRec)
'   - "rowCount": total rows in source for this group
' itemRec dictionary:
'   - "calSet"  : distinct calendar values for this item in this group
'   - "calSum"  : sum calendar values for this item in this group
'   - "descSet" : distinct descriptions for this item in this group
'   - "rowCount": total rows for this item in this group
' -----------------------------
Private Sub AddAgg(ByVal dict As Object, ByVal key As String, ByVal calVal As Variant, ByVal itemVal As String, ByVal descVal As String, ByVal arVal As Variant, ByVal prVal As Variant, ByVal qrVal As Variant, ByVal oeeVal As Variant, ByVal noOrderVal As Variant, ByVal breakTimeVal As Variant, ByVal maintenanceVal As Variant, ByVal trialVal As Variant, ByVal scheduleLossVal As Variant, ByVal plannedDTVal As Variant, ByVal unplannedDTVal As Variant, ByVal standardOutputVal As Variant, ByVal goodKgVal As Variant, ByVal sourceKind As String)
    Dim grp As Object
    Set grp = GetOrCreateGroupRec(dict, key)

    grp("rowCount") = CLng(grp("rowCount")) + 1

    Dim hasNum As Boolean
    Dim calNum As Double
    hasNum = TryToDouble(calVal, calNum)

    If hasNum Then
        grp("calSet")(CStr(calNum)) = True
        grp("calSum") = CDbl(grp("calSum")) + calNum
    End If

    Dim itemKey As String
    itemKey = itemVal
    If Len(itemKey) = 0 Then itemKey = "(none)"

    Dim itemRec As Object
    Set itemRec = GetOrCreateItemRec(grp("itemMap"), itemKey)
    itemRec("rowCount") = CLng(itemRec("rowCount")) + 1
    If hasNum Then
        itemRec("calSet")(CStr(calNum)) = True
        itemRec("calSum") = CDbl(itemRec("calSum")) + calNum
    End If
    If Len(descVal) > 0 Then itemRec("descSet")(descVal) = True

    AddRateValue itemRec, "arSet", arVal, sourceKind
    AddRateValue itemRec, "prSet", prVal, sourceKind
    AddRateValue itemRec, "qrSet", qrVal, sourceKind
    AddRateValue itemRec, "oeeSet", oeeVal, sourceKind

    itemRec("noOrderSum") = CDbl(itemRec("noOrderSum")) + NumberOrZero(noOrderVal)
    itemRec("breakTimeSum") = CDbl(itemRec("breakTimeSum")) + NumberOrZero(breakTimeVal)
    itemRec("maintenanceSum") = CDbl(itemRec("maintenanceSum")) + NumberOrZero(maintenanceVal)
    itemRec("trialSum") = CDbl(itemRec("trialSum")) + NumberOrZero(trialVal)
    itemRec("scheduleLossSum") = CDbl(itemRec("scheduleLossSum")) + NumberOrZero(scheduleLossVal)
    itemRec("plannedDTSum") = CDbl(itemRec("plannedDTSum")) + NumberOrZero(plannedDTVal)
    itemRec("unplannedDTSum") = CDbl(itemRec("unplannedDTSum")) + NumberOrZero(unplannedDTVal)
    itemRec("standardOutputSum") = CDbl(itemRec("standardOutputSum")) + NumberOrZero(standardOutputVal)
    itemRec("goodKgSum") = CDbl(itemRec("goodKgSum")) + NumberOrZero(goodKgVal)
End Sub

Private Function CreateGroupRec() As Object
    Dim d As Object
    Set d = CreateObject("Scripting.Dictionary")
    d.Add "calSet", CreateObject("Scripting.Dictionary")
    d.Add "calSum", CDbl(0)
    d.Add "itemMap", CreateObject("Scripting.Dictionary")
    d.Add "rowCount", CLng(0)
    Set CreateGroupRec = d
End Function

Private Function CreateItemRec() As Object
    Dim d As Object
    Set d = CreateObject("Scripting.Dictionary")
    d.Add "calSet", CreateObject("Scripting.Dictionary")
    d.Add "calSum", CDbl(0)
    d.Add "descSet", CreateObject("Scripting.Dictionary")
    d.Add "arSet", CreateObject("Scripting.Dictionary")
    d.Add "prSet", CreateObject("Scripting.Dictionary")
    d.Add "qrSet", CreateObject("Scripting.Dictionary")
    d.Add "oeeSet", CreateObject("Scripting.Dictionary")
    d.Add "noOrderSum", CDbl(0)
    d.Add "breakTimeSum", CDbl(0)
    d.Add "maintenanceSum", CDbl(0)
    d.Add "trialSum", CDbl(0)
    d.Add "scheduleLossSum", CDbl(0)
    d.Add "plannedDTSum", CDbl(0)
    d.Add "unplannedDTSum", CDbl(0)
    d.Add "standardOutputSum", CDbl(0)
    d.Add "goodKgSum", CDbl(0)
    d.Add "rowCount", CLng(0)
    Set CreateItemRec = d
End Function

Private Function NumberOrZero(ByVal rawVal As Variant) As Double
    Dim n As Double
    If TryToDouble(rawVal, n) Then
        NumberOrZero = n
    Else
        NumberOrZero = 0
    End If
End Function

Private Sub AddRateValue(ByVal itemRec As Object, ByVal setName As String, ByVal rawVal As Variant, ByVal sourceKind As String)
    Dim hasNum As Boolean
    Dim n As Double
    hasNum = TryToDouble(rawVal, n)
    If Not hasNum Then Exit Sub

    If LCase$(sourceKind) = "reports" Then
        n = n / 100#
    End If

    itemRec(setName)(CStr(n)) = True
End Sub

Private Function GetOrCreateGroupRec(ByVal dict As Object, ByVal key As String) As Object
    If Not dict.Exists(key) Then
        dict.Add key, CreateGroupRec()
    End If
    Set GetOrCreateGroupRec = dict(key)
End Function

Private Function GetOrCreateItemRec(ByVal itemMap As Object, ByVal itemKey As String) As Object
    If Not itemMap.Exists(itemKey) Then
        itemMap.Add itemKey, CreateItemRec()
    End If
    Set GetOrCreateItemRec = itemMap(itemKey)
End Function

' -----------------------------
' Output Compare sheet
' -----------------------------
Public Sub WriteCompareGroup(ByVal dictEntry As Object, ByVal dictReports As Object)
    Dim ws As Worksheet
    Set ws = GetOrCreateSheet(ThisWorkbook, "Compare")

    ws.Cells.Clear

    ws.Range("A1").Value = "DateKey"
    ws.Range("B1").Value = "LineKey"
    ws.Range("C1").Value = "ShiftKey"
    ws.Range("D1").Value = "ReguKey"
    ws.Range("E1").Value = "ItemKey"
    ws.Range("F1").Value = "GroupCal_Entry"
    ws.Range("G1").Value = "GroupCal_Reports"
    ws.Range("H1").Value = "GroupCal_Delta"
    ws.Range("I1").Value = "GroupCal_Status"
    ws.Range("J1").Value = "Entry_ItemDistinct"
    ws.Range("K1").Value = "Reports_ItemDistinct"
    ws.Range("L1").Value = "GroupSplitFlag"

    ws.Range("M1").Value = "NoOrder_Entry"
    ws.Range("N1").Value = "NoOrder_Reports"
    ws.Range("O1").Value = "NoOrder_Delta"
    ws.Range("P1").Value = "NoOrder_Status"

    ws.Range("Q1").Value = "BreakTime_Entry"
    ws.Range("R1").Value = "BreakTime_Reports"
    ws.Range("S1").Value = "BreakTime_Delta"
    ws.Range("T1").Value = "BreakTime_Status"

    ws.Range("U1").Value = "Maintenance_Entry"
    ws.Range("V1").Value = "Maintenance_Reports"
    ws.Range("W1").Value = "Maintenance_Delta"
    ws.Range("X1").Value = "Maintenance_Status"

    ws.Range("Y1").Value = "Trial_Entry"
    ws.Range("Z1").Value = "Trial_Reports"
    ws.Range("AA1").Value = "Trial_Delta"
    ws.Range("AB1").Value = "Trial_Status"

    ws.Range("AC1").Value = "ScheduleLoss_Entry"
    ws.Range("AD1").Value = "ScheduleLoss_Reports"
    ws.Range("AE1").Value = "ScheduleLoss_Delta"
    ws.Range("AF1").Value = "ScheduleLoss_Status"

    ws.Range("AG1").Value = "PlannedDT_Entry"
    ws.Range("AH1").Value = "PlannedDT_Reports"
    ws.Range("AI1").Value = "PlannedDT_Delta"
    ws.Range("AJ1").Value = "PlannedDT_Status"

    ws.Range("AK1").Value = "UnplannedDT_Entry"
    ws.Range("AL1").Value = "UnplannedDT_Reports"
    ws.Range("AM1").Value = "UnplannedDT_Delta"
    ws.Range("AN1").Value = "UnplannedDT_Status"

    ws.Range("AO1").Value = "StandardOutput_Entry"
    ws.Range("AP1").Value = "StandardOutput_Reports"
    ws.Range("AQ1").Value = "StandardOutput_Delta"
    ws.Range("AR1").Value = "StandardOutput_Status"

    ws.Range("AS1").Value = "GoodOutputKg_Entry"
    ws.Range("AT1").Value = "GoodOutputKg_Reports"
    ws.Range("AU1").Value = "GoodOutputKg_Delta"
    ws.Range("AV1").Value = "GoodOutputKg_Status"
    ws.Range("AW1").Value = "Key"

    Dim allKeys As Object
    Set allKeys = CreateObject("Scripting.Dictionary")

    Dim k As Variant
    For Each k In dictEntry.Keys
        allKeys(CStr(k)) = True
    Next k
    For Each k In dictReports.Keys
        allKeys(CStr(k)) = True
    Next k

    Dim rowOut As Long
    rowOut = 2

    For Each k In allKeys.Keys
        Dim parts() As String
        parts = Split(CStr(k), "|")
        If UBound(parts) < 3 Then GoTo NextGroup

        Dim eGrp As Object, rGrp As Object
        Set eGrp = Nothing
        Set rGrp = Nothing

        If dictEntry.Exists(CStr(k)) Then Set eGrp = dictEntry(CStr(k))
        If dictReports.Exists(CStr(k)) Then Set rGrp = dictReports(CStr(k))

        Dim entryGroupCal As Variant, rptGroupCal As Variant
        Dim entryDistinct As Long, reportsDistinct As Long

        entryGroupCal = GetGroupCalSum(eGrp)
        rptGroupCal = GetGroupCalSum(rGrp)
        entryDistinct = GetGroupItemDistinctCount(eGrp)
        reportsDistinct = GetGroupItemDistinctCount(rGrp)

        Dim entryNoOrder As Variant, reportsNoOrder As Variant
        Dim entryBreakTime As Variant, reportsBreakTime As Variant
        Dim entryMaintenance As Variant, reportsMaintenance As Variant
        Dim entryTrial As Variant, reportsTrial As Variant
        Dim entryScheduleLoss As Variant, reportsScheduleLoss As Variant
        Dim entryPlannedDT As Variant, reportsPlannedDT As Variant
        Dim entryUnplannedDT As Variant, reportsUnplannedDT As Variant
        Dim entryStdOut As Variant, reportsStdOut As Variant
        Dim entryGoodKg As Variant, reportsGoodKg As Variant

        entryNoOrder = GetGroupMetricSum(eGrp, "noOrderSum")
        reportsNoOrder = GetGroupMetricSum(rGrp, "noOrderSum")
        entryBreakTime = GetGroupMetricSum(eGrp, "breakTimeSum")
        reportsBreakTime = GetGroupMetricSum(rGrp, "breakTimeSum")
        entryMaintenance = GetGroupMetricSum(eGrp, "maintenanceSum")
        reportsMaintenance = GetGroupMetricSum(rGrp, "maintenanceSum")
        entryTrial = GetGroupMetricSum(eGrp, "trialSum")
        reportsTrial = GetGroupMetricSum(rGrp, "trialSum")
        entryScheduleLoss = GetGroupMetricSum(eGrp, "scheduleLossSum")
        reportsScheduleLoss = GetGroupMetricSum(rGrp, "scheduleLossSum")
        entryPlannedDT = GetGroupMetricSum(eGrp, "plannedDTSum")
        reportsPlannedDT = GetGroupMetricSum(rGrp, "plannedDTSum")
        entryUnplannedDT = GetGroupMetricSum(eGrp, "unplannedDTSum")
        reportsUnplannedDT = GetGroupMetricSum(rGrp, "unplannedDTSum")
        entryStdOut = GetGroupMetricSum(eGrp, "standardOutputSum")
        reportsStdOut = GetGroupMetricSum(rGrp, "standardOutputSum")
        entryGoodKg = GetGroupMetricSum(eGrp, "goodKgSum")
        reportsGoodKg = GetGroupMetricSum(rGrp, "goodKgSum")

        ws.Cells(rowOut, 1).Value = parts(0)
        ws.Cells(rowOut, 2).Value = parts(1)
        ws.Cells(rowOut, 3).Value = parts(2)
        ws.Cells(rowOut, 4).Value = parts(3)
        ws.Cells(rowOut, 5).Value = "(group)"

        ws.Cells(rowOut, 6).Value = entryGroupCal
        ws.Cells(rowOut, 7).Value = rptGroupCal
        ws.Cells(rowOut, 8).Value = BuildDelta(entryGroupCal, rptGroupCal)
        ws.Cells(rowOut, 9).Value = BuildGroupCalStatus(entryGroupCal, rptGroupCal)
        ws.Cells(rowOut, 10).Value = entryDistinct
        ws.Cells(rowOut, 11).Value = reportsDistinct
        ws.Cells(rowOut, 12).Value = BuildGroupSplitFlag(GetGroupCalDistinctCount(eGrp), GetGroupCalDistinctCount(rGrp))

        ws.Cells(rowOut, 13).Value = entryNoOrder
        ws.Cells(rowOut, 14).Value = reportsNoOrder
        ws.Cells(rowOut, 15).Value = BuildDelta(entryNoOrder, reportsNoOrder)
        ws.Cells(rowOut, 16).Value = BuildMetricStatus(entryNoOrder, reportsNoOrder, 0)

        ws.Cells(rowOut, 17).Value = entryBreakTime
        ws.Cells(rowOut, 18).Value = reportsBreakTime
        ws.Cells(rowOut, 19).Value = BuildDelta(entryBreakTime, reportsBreakTime)
        ws.Cells(rowOut, 20).Value = BuildMetricStatus(entryBreakTime, reportsBreakTime, 0)

        ws.Cells(rowOut, 21).Value = entryMaintenance
        ws.Cells(rowOut, 22).Value = reportsMaintenance
        ws.Cells(rowOut, 23).Value = BuildDelta(entryMaintenance, reportsMaintenance)
        ws.Cells(rowOut, 24).Value = BuildMetricStatus(entryMaintenance, reportsMaintenance, 0)

        ws.Cells(rowOut, 25).Value = entryTrial
        ws.Cells(rowOut, 26).Value = reportsTrial
        ws.Cells(rowOut, 27).Value = BuildDelta(entryTrial, reportsTrial)
        ws.Cells(rowOut, 28).Value = BuildMetricStatus(entryTrial, reportsTrial, 0)

        ws.Cells(rowOut, 29).Value = entryScheduleLoss
        ws.Cells(rowOut, 30).Value = reportsScheduleLoss
        ws.Cells(rowOut, 31).Value = BuildDelta(entryScheduleLoss, reportsScheduleLoss)
        ws.Cells(rowOut, 32).Value = BuildMetricStatus(entryScheduleLoss, reportsScheduleLoss, 0)

        ws.Cells(rowOut, 33).Value = entryPlannedDT
        ws.Cells(rowOut, 34).Value = reportsPlannedDT
        ws.Cells(rowOut, 35).Value = BuildDelta(entryPlannedDT, reportsPlannedDT)
        ws.Cells(rowOut, 36).Value = BuildMetricStatus(entryPlannedDT, reportsPlannedDT, 0)

        ws.Cells(rowOut, 37).Value = entryUnplannedDT
        ws.Cells(rowOut, 38).Value = reportsUnplannedDT
        ws.Cells(rowOut, 39).Value = BuildDelta(entryUnplannedDT, reportsUnplannedDT)
        ws.Cells(rowOut, 40).Value = BuildMetricStatus(entryUnplannedDT, reportsUnplannedDT, 0)

        ws.Cells(rowOut, 41).Value = entryStdOut
        ws.Cells(rowOut, 42).Value = reportsStdOut
        ws.Cells(rowOut, 43).Value = BuildDelta(entryStdOut, reportsStdOut)
        ws.Cells(rowOut, 44).Value = BuildMetricStatus(entryStdOut, reportsStdOut, STDOUT_TOLERANCE)

        ws.Cells(rowOut, 45).Value = entryGoodKg
        ws.Cells(rowOut, 46).Value = reportsGoodKg
        ws.Cells(rowOut, 47).Value = BuildDelta(entryGoodKg, reportsGoodKg)
        ws.Cells(rowOut, 48).Value = BuildMetricStatus(entryGoodKg, reportsGoodKg, GOODKG_TOLERANCE)
        ws.Cells(rowOut, 49).Value = CStr(k)

        rowOut = rowOut + 1
NextGroup:
    Next k

    ws.Rows(1).Font.Bold = True
    ws.Columns("A:AW").EntireColumn.AutoFit
End Sub

Public Sub WriteCompare(ByVal dictEntry As Object, ByVal dictReports As Object)
    Dim ws As Worksheet
    Set ws = GetOrCreateSheet(ThisWorkbook, "Compare")

    ws.Cells.Clear

    ws.Range("A1").Value = "DateKey"
    ws.Range("B1").Value = "LineKey"
    ws.Range("C1").Value = "ShiftKey"
    ws.Range("D1").Value = "ReguKey"
    ws.Range("E1").Value = "ItemKey"
    ws.Range("F1").Value = "Entry_ItemCalSum"
    ws.Range("G1").Value = "Reports_ItemCalSum"
    ws.Range("H1").Value = "ItemDelta"
    ws.Range("I1").Value = "ItemCalStatus"
    ws.Range("J1").Value = "Entry_GroupCalSum"
    ws.Range("K1").Value = "Reports_GroupCalSum"
    ws.Range("L1").Value = "GroupDelta"
    ws.Range("M1").Value = "GroupCalStatus"
    ws.Range("N1").Value = "Entry_GroupCalDistinct"
    ws.Range("O1").Value = "Reports_GroupCalDistinct"
    ws.Range("P1").Value = "GroupSplitFlag"
    ws.Range("Q1").Value = "Entry_DescCount"
    ws.Range("R1").Value = "Entry_DescSample"
    ws.Range("S1").Value = "Reports_DescCount"
    ws.Range("T1").Value = "Reports_DescSample"
    ws.Range("U1").Value = "DescStatus"
    ws.Range("V1").Value = "Entry_AR"
    ws.Range("W1").Value = "Reports_AR"
    ws.Range("X1").Value = "AR_Delta"
    ws.Range("Y1").Value = "AR_Status"
    ws.Range("Z1").Value = "Entry_PR"
    ws.Range("AA1").Value = "Reports_PR"
    ws.Range("AB1").Value = "PR_Delta"
    ws.Range("AC1").Value = "PR_Status"
    ws.Range("AD1").Value = "Entry_QR"
    ws.Range("AE1").Value = "Reports_QR"
    ws.Range("AF1").Value = "QR_Delta"
    ws.Range("AG1").Value = "QR_Status"
    ws.Range("AH1").Value = "Entry_OEE"
    ws.Range("AI1").Value = "Reports_OEE"
    ws.Range("AJ1").Value = "OEE_Delta"
    ws.Range("AK1").Value = "OEE_Status"
    ws.Range("AL1").Value = "Entry_NoOrder"
    ws.Range("AM1").Value = "Reports_NoOrder"
    ws.Range("AN1").Value = "NoOrder_Delta"
    ws.Range("AO1").Value = "NoOrder_Status"
    ws.Range("AP1").Value = "Entry_BreakTime"
    ws.Range("AQ1").Value = "Reports_BreakTime"
    ws.Range("AR1").Value = "BreakTime_Delta"
    ws.Range("AS1").Value = "BreakTime_Status"
    ws.Range("AT1").Value = "Entry_Maintenance"
    ws.Range("AU1").Value = "Reports_Maintenance"
    ws.Range("AV1").Value = "Maintenance_Delta"
    ws.Range("AW1").Value = "Maintenance_Status"
    ws.Range("AX1").Value = "Entry_Trial"
    ws.Range("AY1").Value = "Reports_Trial"
    ws.Range("AZ1").Value = "Trial_Delta"
    ws.Range("BA1").Value = "Trial_Status"
    ws.Range("BB1").Value = "Entry_ScheduleLoss"
    ws.Range("BC1").Value = "Reports_ScheduleLoss"
    ws.Range("BD1").Value = "ScheduleLoss_Delta"
    ws.Range("BE1").Value = "ScheduleLoss_Status"
    ws.Range("BF1").Value = "Entry_PlannedDT"
    ws.Range("BG1").Value = "Reports_PlannedDT"
    ws.Range("BH1").Value = "PlannedDT_Delta"
    ws.Range("BI1").Value = "PlannedDT_Status"
    ws.Range("BJ1").Value = "Entry_UnplannedDT"
    ws.Range("BK1").Value = "Reports_UnplannedDT"
    ws.Range("BL1").Value = "UnplannedDT_Delta"
    ws.Range("BM1").Value = "UnplannedDT_Status"
    ws.Range("BN1").Value = "Entry_StandardOutput"
    ws.Range("BO1").Value = "Reports_StandardOutput"
    ws.Range("BP1").Value = "StandardOutput_Delta"
    ws.Range("BQ1").Value = "StandardOutput_Status"
    ws.Range("BR1").Value = "Entry_GoodOutputKg"
    ws.Range("BS1").Value = "Reports_GoodOutputKg"
    ws.Range("BT1").Value = "GoodOutputKg_Delta"
    ws.Range("BU1").Value = "GoodOutputKg_Status"
    ws.Range("BV1").Value = "Key"

    Dim allKeys As Object
    Set allKeys = CreateObject("Scripting.Dictionary")

    Dim k As Variant
    For Each k In dictEntry.Keys
        allKeys(k) = True
    Next k
    For Each k In dictReports.Keys
        allKeys(k) = True
    Next k

    Dim rowOut As Long
    rowOut = 2

    For Each k In allKeys.Keys
        Dim parts() As String
        parts = Split(CStr(k), "|")

        Dim eGrp As Object, rGrp As Object
        Set eGrp = Nothing
        Set rGrp = Nothing
        If dictEntry.Exists(k) Then Set eGrp = dictEntry(k)
        If dictReports.Exists(k) Then Set rGrp = dictReports(k)

        Dim entryGroupCal As Variant, rptGroupCal As Variant
        Dim entryUniq As Long, rptUniq As Long
        entryGroupCal = GetGroupCalSum(eGrp)
        rptGroupCal = GetGroupCalSum(rGrp)
        entryUniq = GetGroupCalDistinctCount(eGrp)
        rptUniq = GetGroupCalDistinctCount(rGrp)

        Dim itemKeys As Object
        Set itemKeys = CreateObject("Scripting.Dictionary")

        If Not eGrp Is Nothing Then
            Dim ek As Variant
            For Each ek In eGrp("itemMap").Keys
                itemKeys(CStr(ek)) = True
            Next ek
        End If

        If Not rGrp Is Nothing Then
            Dim rk As Variant
            For Each rk In rGrp("itemMap").Keys
                itemKeys(CStr(rk)) = True
            Next rk
        End If

        If itemKeys.Count = 0 Then itemKeys("(none)") = True

        Dim mapEntryToReport As Object, mapReportToEntry As Object
        Set mapEntryToReport = CreateObject("Scripting.Dictionary")
        Set mapReportToEntry = CreateObject("Scripting.Dictionary")
        Dim suppressEntryRows As Object
        Set suppressEntryRows = CreateObject("Scripting.Dictionary")

        If Not eGrp Is Nothing And Not rGrp Is Nothing Then
            BuildAutoDescPairs eGrp("itemMap"), rGrp("itemMap"), mapEntryToReport, mapReportToEntry
            MarkMirrorPairsToSuppressEntryRows eGrp("itemMap"), rGrp("itemMap"), mapEntryToReport, suppressEntryRows
        End If

        Dim itemKey As Variant
        For Each itemKey In itemKeys.Keys
            Dim itemKeyText As String
            Dim entryLookupKey As String, reportsLookupKey As String
            Dim displayItemKey As String
            Dim isAutoDescMatch As Boolean

            itemKeyText = CStr(itemKey)

            If suppressEntryRows.Exists(itemKeyText) Then
                GoTo NextItemKey
            End If

            If mapReportToEntry.Exists(itemKeyText) Then
                GoTo NextItemKey
            End If

            entryLookupKey = itemKeyText
            reportsLookupKey = itemKeyText
            displayItemKey = itemKeyText
            isAutoDescMatch = False

            If mapEntryToReport.Exists(itemKeyText) Then
                reportsLookupKey = CStr(mapEntryToReport(itemKeyText))
                isAutoDescMatch = True
            End If

            Dim eItemRec As Object, rItemRec As Object
            Set eItemRec = Nothing
            Set rItemRec = Nothing

            If Not eGrp Is Nothing Then
                If eGrp("itemMap").Exists(entryLookupKey) Then Set eItemRec = eGrp("itemMap")(entryLookupKey)
            End If
            If Not rGrp Is Nothing Then
                If rGrp("itemMap").Exists(reportsLookupKey) Then Set rItemRec = rGrp("itemMap")(reportsLookupKey)
            End If

            Dim entryItemCal As Variant, rptItemCal As Variant
            Dim entryDescCount As Long, reportsDescCount As Long
            Dim entryDescSample As String, reportsDescSample As String
            Dim entryAR As Variant, reportsAR As Variant
            Dim entryPR As Variant, reportsPR As Variant
            Dim entryQR As Variant, reportsQR As Variant
            Dim entryOEE As Variant, reportsOEE As Variant
            Dim entryNoOrder As Variant, reportsNoOrder As Variant
            Dim entryBreakTime As Variant, reportsBreakTime As Variant
            Dim entryMaintenance As Variant, reportsMaintenance As Variant
            Dim entryTrial As Variant, reportsTrial As Variant
            Dim entryScheduleLoss As Variant, reportsScheduleLoss As Variant
            Dim entryPlannedDT As Variant, reportsPlannedDT As Variant
            Dim entryUnplannedDT As Variant, reportsUnplannedDT As Variant
            Dim entryStdOut As Variant, reportsStdOut As Variant
            Dim entryGoodKg As Variant, reportsGoodKg As Variant
            Dim entryARCount As Long, reportsARCount As Long
            Dim entryPRCount As Long, reportsPRCount As Long
            Dim entryQRCount As Long, reportsQRCount As Long
            Dim entryOEECount As Long, reportsOEECount As Long
            Dim hasEntryItem As Boolean, hasReportsItem As Boolean
            Dim itemCalStatus As String, descStatus As String
            Dim arStatus As String, prStatus As String, qrStatus As String, oeeStatus As String
            Dim noOrderStatus As String, breakTimeStatus As String, maintenanceStatus As String
            Dim trialStatus As String, scheduleLossStatus As String, plannedDTStatus As String
            Dim unplannedDTStatus As String, stdOutStatus As String, goodKgStatus As String
            Dim expectedConsolidation As Boolean

            entryItemCal = Empty
            rptItemCal = Empty
            entryDescCount = 0
            reportsDescCount = 0
            entryDescSample = ""
            reportsDescSample = ""
            entryAR = Empty: reportsAR = Empty
            entryPR = Empty: reportsPR = Empty
            entryQR = Empty: reportsQR = Empty
            entryOEE = Empty: reportsOEE = Empty
            entryNoOrder = Empty: reportsNoOrder = Empty
            entryBreakTime = Empty: reportsBreakTime = Empty
            entryMaintenance = Empty: reportsMaintenance = Empty
            entryTrial = Empty: reportsTrial = Empty
            entryScheduleLoss = Empty: reportsScheduleLoss = Empty
            entryPlannedDT = Empty: reportsPlannedDT = Empty
            entryUnplannedDT = Empty: reportsUnplannedDT = Empty
            entryStdOut = Empty: reportsStdOut = Empty
            entryGoodKg = Empty: reportsGoodKg = Empty
            entryARCount = 0: reportsARCount = 0
            entryPRCount = 0: reportsPRCount = 0
            entryQRCount = 0: reportsQRCount = 0
            entryOEECount = 0: reportsOEECount = 0

            If Not eItemRec Is Nothing Then
                entryItemCal = GetItemCalSum(eItemRec)
                entryDescCount = CLng(eItemRec("descSet").Count)
                entryDescSample = SetToSample(eItemRec("descSet"), 3)
                entryARCount = GetRateSetCount(eItemRec, "arSet")
                entryPRCount = GetRateSetCount(eItemRec, "prSet")
                entryQRCount = GetRateSetCount(eItemRec, "qrSet")
                entryOEECount = GetRateSetCount(eItemRec, "oeeSet")
                entryAR = GetSingleRateValue(eItemRec, "arSet")
                entryPR = GetSingleRateValue(eItemRec, "prSet")
                entryQR = GetSingleRateValue(eItemRec, "qrSet")
                entryOEE = GetSingleRateValue(eItemRec, "oeeSet")
                entryNoOrder = GetItemMetricSum(eItemRec, "noOrderSum")
                entryBreakTime = GetItemMetricSum(eItemRec, "breakTimeSum")
                entryMaintenance = GetItemMetricSum(eItemRec, "maintenanceSum")
                entryTrial = GetItemMetricSum(eItemRec, "trialSum")
                entryScheduleLoss = GetItemMetricSum(eItemRec, "scheduleLossSum")
                entryPlannedDT = GetItemMetricSum(eItemRec, "plannedDTSum")
                entryUnplannedDT = GetItemMetricSum(eItemRec, "unplannedDTSum")
                entryStdOut = GetItemMetricSum(eItemRec, "standardOutputSum")
                entryGoodKg = GetItemMetricSum(eItemRec, "goodKgSum")
            End If

            If Not rItemRec Is Nothing Then
                rptItemCal = GetItemCalSum(rItemRec)
                reportsDescCount = CLng(rItemRec("descSet").Count)
                reportsDescSample = SetToSample(rItemRec("descSet"), 3)
                reportsARCount = GetRateSetCount(rItemRec, "arSet")
                reportsPRCount = GetRateSetCount(rItemRec, "prSet")
                reportsQRCount = GetRateSetCount(rItemRec, "qrSet")
                reportsOEECount = GetRateSetCount(rItemRec, "oeeSet")
                reportsAR = GetSingleRateValue(rItemRec, "arSet")
                reportsPR = GetSingleRateValue(rItemRec, "prSet")
                reportsQR = GetSingleRateValue(rItemRec, "qrSet")
                reportsOEE = GetSingleRateValue(rItemRec, "oeeSet")
                reportsNoOrder = GetItemMetricSum(rItemRec, "noOrderSum")
                reportsBreakTime = GetItemMetricSum(rItemRec, "breakTimeSum")
                reportsMaintenance = GetItemMetricSum(rItemRec, "maintenanceSum")
                reportsTrial = GetItemMetricSum(rItemRec, "trialSum")
                reportsScheduleLoss = GetItemMetricSum(rItemRec, "scheduleLossSum")
                reportsPlannedDT = GetItemMetricSum(rItemRec, "plannedDTSum")
                reportsUnplannedDT = GetItemMetricSum(rItemRec, "unplannedDTSum")
                reportsStdOut = GetItemMetricSum(rItemRec, "standardOutputSum")
                reportsGoodKg = GetItemMetricSum(rItemRec, "goodKgSum")
            End If

            If displayItemKey = "(none)" Then
                entryAR = Empty: reportsAR = Empty
                entryPR = Empty: reportsPR = Empty
                entryQR = Empty: reportsQR = Empty
                entryOEE = Empty: reportsOEE = Empty
            End If

            hasEntryItem = Not eItemRec Is Nothing
            hasReportsItem = Not rItemRec Is Nothing

            itemCalStatus = BuildItemCalStatus(entryItemCal, rptItemCal)
            descStatus = BuildDescStatus(displayItemKey, hasEntryItem, entryDescCount, hasReportsItem, reportsDescCount, entryDescSample, reportsDescSample)
            arStatus = BuildRateStatus(displayItemKey, entryAR, reportsAR, entryARCount, reportsARCount)
            prStatus = BuildRateStatus(displayItemKey, entryPR, reportsPR, entryPRCount, reportsPRCount)
            qrStatus = BuildRateStatus(displayItemKey, entryQR, reportsQR, entryQRCount, reportsQRCount)
            oeeStatus = BuildRateStatus(displayItemKey, entryOEE, reportsOEE, entryOEECount, reportsOEECount)
            noOrderStatus = BuildMetricStatus(entryNoOrder, reportsNoOrder, 0)
            breakTimeStatus = BuildMetricStatus(entryBreakTime, reportsBreakTime, 0)
            maintenanceStatus = BuildMetricStatus(entryMaintenance, reportsMaintenance, 0)
            trialStatus = BuildMetricStatus(entryTrial, reportsTrial, 0)
            scheduleLossStatus = BuildMetricStatus(entryScheduleLoss, reportsScheduleLoss, 0)
            plannedDTStatus = BuildMetricStatus(entryPlannedDT, reportsPlannedDT, 0)
            unplannedDTStatus = BuildMetricStatus(entryUnplannedDT, reportsUnplannedDT, 0)
            stdOutStatus = BuildMetricStatus(entryStdOut, reportsStdOut, STDOUT_TOLERANCE)
            goodKgStatus = BuildMetricStatus(entryGoodKg, reportsGoodKg, GOODKG_TOLERANCE)

            expectedConsolidation = IsExpectedItemOnlyDifference(displayItemKey, hasEntryItem, hasReportsItem, entryGroupCal, rptGroupCal)
            If expectedConsolidation Then
                itemCalStatus = "ExpectedConsolidation"
                descStatus = "ExpectedConsolidation"
                arStatus = "ExpectedConsolidation"
                prStatus = "ExpectedConsolidation"
                qrStatus = "ExpectedConsolidation"
                oeeStatus = "ExpectedConsolidation"
                noOrderStatus = "ExpectedConsolidation"
                breakTimeStatus = "ExpectedConsolidation"
                maintenanceStatus = "ExpectedConsolidation"
                trialStatus = "ExpectedConsolidation"
                scheduleLossStatus = "ExpectedConsolidation"
                plannedDTStatus = "ExpectedConsolidation"
                unplannedDTStatus = "ExpectedConsolidation"
                stdOutStatus = "ExpectedConsolidation"
                goodKgStatus = "ExpectedConsolidation"
            End If

            If isAutoDescMatch Then
                descStatus = "AutoDescMatch"
            End If

            ws.Cells(rowOut, 1).Value = parts(0)
            ws.Cells(rowOut, 2).Value = parts(1)
            ws.Cells(rowOut, 3).Value = parts(2)
            ws.Cells(rowOut, 4).Value = parts(3)
            ws.Cells(rowOut, 5).Value = displayItemKey

            ws.Cells(rowOut, 6).Value = entryItemCal
            ws.Cells(rowOut, 7).Value = rptItemCal
            If IsEmpty(entryItemCal) Or IsEmpty(rptItemCal) Then
                ws.Cells(rowOut, 8).Value = Empty
            Else
                ws.Cells(rowOut, 8).Value = CDbl(entryItemCal) - CDbl(rptItemCal)
            End If

            ws.Cells(rowOut, 9).Value = itemCalStatus
            ws.Cells(rowOut, 10).Value = entryGroupCal
            ws.Cells(rowOut, 11).Value = rptGroupCal
            If IsEmpty(entryGroupCal) Or IsEmpty(rptGroupCal) Then
                ws.Cells(rowOut, 12).Value = Empty
            Else
                ws.Cells(rowOut, 12).Value = CDbl(entryGroupCal) - CDbl(rptGroupCal)
            End If

            ws.Cells(rowOut, 13).Value = BuildGroupCalStatus(entryGroupCal, rptGroupCal)
            ws.Cells(rowOut, 14).Value = entryUniq
            ws.Cells(rowOut, 15).Value = rptUniq
            ws.Cells(rowOut, 16).Value = BuildGroupSplitFlag(entryUniq, rptUniq)
            ws.Cells(rowOut, 17).Value = entryDescCount
            ws.Cells(rowOut, 18).Value = entryDescSample
            ws.Cells(rowOut, 19).Value = reportsDescCount
            ws.Cells(rowOut, 20).Value = reportsDescSample
            ws.Cells(rowOut, 21).Value = descStatus
            ws.Cells(rowOut, 22).Value = entryAR
            ws.Cells(rowOut, 23).Value = reportsAR
            ws.Cells(rowOut, 24).Value = BuildDelta(entryAR, reportsAR)
            ws.Cells(rowOut, 25).Value = arStatus
            ws.Cells(rowOut, 26).Value = entryPR
            ws.Cells(rowOut, 27).Value = reportsPR
            ws.Cells(rowOut, 28).Value = BuildDelta(entryPR, reportsPR)
            ws.Cells(rowOut, 29).Value = prStatus
            ws.Cells(rowOut, 30).Value = entryQR
            ws.Cells(rowOut, 31).Value = reportsQR
            ws.Cells(rowOut, 32).Value = BuildDelta(entryQR, reportsQR)
            ws.Cells(rowOut, 33).Value = qrStatus
            ws.Cells(rowOut, 34).Value = entryOEE
            ws.Cells(rowOut, 35).Value = reportsOEE
            ws.Cells(rowOut, 36).Value = BuildDelta(entryOEE, reportsOEE)
            ws.Cells(rowOut, 37).Value = oeeStatus
            ws.Cells(rowOut, 38).Value = entryNoOrder
            ws.Cells(rowOut, 39).Value = reportsNoOrder
            ws.Cells(rowOut, 40).Value = BuildDelta(entryNoOrder, reportsNoOrder)
            ws.Cells(rowOut, 41).Value = noOrderStatus
            ws.Cells(rowOut, 42).Value = entryBreakTime
            ws.Cells(rowOut, 43).Value = reportsBreakTime
            ws.Cells(rowOut, 44).Value = BuildDelta(entryBreakTime, reportsBreakTime)
            ws.Cells(rowOut, 45).Value = breakTimeStatus
            ws.Cells(rowOut, 46).Value = entryMaintenance
            ws.Cells(rowOut, 47).Value = reportsMaintenance
            ws.Cells(rowOut, 48).Value = BuildDelta(entryMaintenance, reportsMaintenance)
            ws.Cells(rowOut, 49).Value = maintenanceStatus
            ws.Cells(rowOut, 50).Value = entryTrial
            ws.Cells(rowOut, 51).Value = reportsTrial
            ws.Cells(rowOut, 52).Value = BuildDelta(entryTrial, reportsTrial)
            ws.Cells(rowOut, 53).Value = trialStatus
            ws.Cells(rowOut, 54).Value = entryScheduleLoss
            ws.Cells(rowOut, 55).Value = reportsScheduleLoss
            ws.Cells(rowOut, 56).Value = BuildDelta(entryScheduleLoss, reportsScheduleLoss)
            ws.Cells(rowOut, 57).Value = scheduleLossStatus
            ws.Cells(rowOut, 58).Value = entryPlannedDT
            ws.Cells(rowOut, 59).Value = reportsPlannedDT
            ws.Cells(rowOut, 60).Value = BuildDelta(entryPlannedDT, reportsPlannedDT)
            ws.Cells(rowOut, 61).Value = plannedDTStatus
            ws.Cells(rowOut, 62).Value = entryUnplannedDT
            ws.Cells(rowOut, 63).Value = reportsUnplannedDT
            ws.Cells(rowOut, 64).Value = BuildDelta(entryUnplannedDT, reportsUnplannedDT)
            ws.Cells(rowOut, 65).Value = unplannedDTStatus
            ws.Cells(rowOut, 66).Value = entryStdOut
            ws.Cells(rowOut, 67).Value = reportsStdOut
            ws.Cells(rowOut, 68).Value = BuildDelta(entryStdOut, reportsStdOut)
            ws.Cells(rowOut, 69).Value = stdOutStatus
            ws.Cells(rowOut, 70).Value = entryGoodKg
            ws.Cells(rowOut, 71).Value = reportsGoodKg
            ws.Cells(rowOut, 72).Value = BuildDelta(entryGoodKg, reportsGoodKg)
            ws.Cells(rowOut, 73).Value = goodKgStatus
            ws.Cells(rowOut, 74).Value = CStr(k)

            rowOut = rowOut + 1
NextItemKey:
        Next itemKey
    Next k

    ws.Rows(1).Font.Bold = True
    ws.Columns("A:BV").EntireColumn.AutoFit
End Sub

Private Function BuildDelta(ByVal leftVal As Variant, ByVal rightVal As Variant) As Variant
    If IsEmpty(leftVal) Or IsEmpty(rightVal) Then
        BuildDelta = Empty
    Else
        BuildDelta = CDbl(leftVal) - CDbl(rightVal)
    End If
End Function

Private Function BuildRateStatus(ByVal itemKey As String, ByVal entryVal As Variant, ByVal reportsVal As Variant, ByVal entryCount As Long, ByVal reportsCount As Long) As String
    If itemKey = "(none)" Then
        BuildRateStatus = "NoItem"
    ElseIf entryCount > 1 And reportsCount > 1 Then
        BuildRateStatus = "AmbiguousBoth"
    ElseIf entryCount > 1 Then
        BuildRateStatus = "AmbiguousEntry"
    ElseIf reportsCount > 1 Then
        BuildRateStatus = "AmbiguousReports"
    ElseIf IsEmpty(entryVal) And IsEmpty(reportsVal) Then
        BuildRateStatus = "BothMissing"
    ElseIf IsEmpty(entryVal) Then
        BuildRateStatus = "MissingInEntry"
    ElseIf IsEmpty(reportsVal) Then
        BuildRateStatus = "MissingInReports"
    ElseIf Abs(CDbl(entryVal) - CDbl(reportsVal)) <= RATE_TOLERANCE Then
        BuildRateStatus = "OK"
    Else
        BuildRateStatus = "Mismatch"
    End If
End Function

Private Function BuildMetricStatus(ByVal entryVal As Variant, ByVal reportsVal As Variant, ByVal tolerance As Double) As String
    If IsEmpty(entryVal) And IsEmpty(reportsVal) Then
        BuildMetricStatus = "BothMissing"
    ElseIf IsEmpty(entryVal) Then
        BuildMetricStatus = "MissingInEntry"
    ElseIf IsEmpty(reportsVal) Then
        BuildMetricStatus = "MissingInReports"
    ElseIf Abs(CDbl(entryVal) - CDbl(reportsVal)) <= tolerance Then
        BuildMetricStatus = "OK"
    Else
        BuildMetricStatus = "Mismatch"
    End If
End Function

Private Function GetItemMetricSum(ByVal itemRec As Object, ByVal metricName As String) As Variant
    If itemRec Is Nothing Then
        GetItemMetricSum = Empty
    ElseIf Not itemRec.Exists(metricName) Then
        GetItemMetricSum = Empty
    ElseIf CLng(itemRec("rowCount")) = 0 Then
        GetItemMetricSum = Empty
    Else
        GetItemMetricSum = CDbl(itemRec(metricName))
    End If
End Function

Private Function GetRateSetCount(ByVal itemRec As Object, ByVal setName As String) As Long
    If itemRec Is Nothing Then
        GetRateSetCount = 0
    ElseIf Not itemRec.Exists(setName) Then
        GetRateSetCount = 0
    Else
        GetRateSetCount = CLng(itemRec(setName).Count)
    End If
End Function

Private Function GetSingleRateValue(ByVal itemRec As Object, ByVal setName As String) As Variant
    Dim rateSet As Object
    Set rateSet = Nothing

    If itemRec Is Nothing Then
        GetSingleRateValue = Empty
        Exit Function
    End If

    If Not itemRec.Exists(setName) Then
        GetSingleRateValue = Empty
        Exit Function
    End If

    Set rateSet = itemRec(setName)
    If rateSet.Count = 0 Then
        GetSingleRateValue = Empty
        Exit Function
    End If

    Dim k As Variant
    For Each k In rateSet.Keys
        Dim n As Double
        If TryToDouble(CStr(k), n) Then
            GetSingleRateValue = n
            Exit Function
        End If
    Next k

    GetSingleRateValue = Empty
End Function

Private Function BuildItemCalStatus(ByVal entryItemCal As Variant, ByVal rptItemCal As Variant) As String
    If IsEmpty(entryItemCal) And IsEmpty(rptItemCal) Then
        BuildItemCalStatus = "BothMissing"
    ElseIf IsEmpty(entryItemCal) Then
        BuildItemCalStatus = "MissingInEntry"
    ElseIf IsEmpty(rptItemCal) Then
        BuildItemCalStatus = "MissingInReports"
    ElseIf CDbl(entryItemCal) = CDbl(rptItemCal) Then
        BuildItemCalStatus = "OK"
    Else
        BuildItemCalStatus = "Mismatch"
    End If
End Function

Private Function BuildGroupCalStatus(ByVal entryGroupCal As Variant, ByVal rptGroupCal As Variant) As String
    If IsEmpty(entryGroupCal) And IsEmpty(rptGroupCal) Then
        BuildGroupCalStatus = "BothMissing"
    ElseIf IsEmpty(entryGroupCal) Then
        BuildGroupCalStatus = "MissingInEntry"
    ElseIf IsEmpty(rptGroupCal) Then
        BuildGroupCalStatus = "MissingInReports"
    ElseIf CDbl(entryGroupCal) = CDbl(rptGroupCal) Then
        BuildGroupCalStatus = "OK"
    Else
        BuildGroupCalStatus = "Mismatch"
    End If
End Function

Private Function BuildGroupSplitFlag(ByVal entryDistinct As Long, ByVal rptDistinct As Long) As String
    If entryDistinct > 1 Or rptDistinct > 1 Then
        BuildGroupSplitFlag = "Split"
    Else
        BuildGroupSplitFlag = "Single"
    End If
End Function

Private Function BuildDescStatus(ByVal itemKey As String, ByVal hasEntryItem As Boolean, ByVal entryDescCount As Long, ByVal hasRptItem As Boolean, ByVal rptDescCount As Long, ByVal entryDescSample As String, ByVal rptDescSample As String) As String

    If itemKey = "(none)" Then
        BuildDescStatus = "NoItem"
    ElseIf entryDescCount > 1 Or rptDescCount > 1 Then
        BuildDescStatus = "AmbiguousDesc"
    ElseIf hasEntryItem And entryDescCount = 0 And hasRptItem And rptDescCount = 0 Then
        BuildDescStatus = "MissingDescBoth"
    ElseIf hasEntryItem And entryDescCount = 0 Then
        BuildDescStatus = "MissingDescInEntry"
    ElseIf hasRptItem And rptDescCount = 0 Then
        BuildDescStatus = "MissingDescInReports"
    ElseIf Not hasEntryItem Or Not hasRptItem Then
        BuildDescStatus = "ItemOnlyOneSide"
    ElseIf Len(entryDescSample) > 0 And Len(rptDescSample) > 0 And StrComp(entryDescSample, rptDescSample, vbTextCompare) <> 0 Then
        BuildDescStatus = "DifferentDesc"
    Else
        BuildDescStatus = "OK"
    End If
End Function

Private Function IsWipItem(ByVal itemKey As String) As Boolean
    Dim s As String
    s = Trim$(itemKey)
    If Len(s) = 0 Then Exit Function
    IsWipItem = (Left$(s, 5) = "1215-")
End Function

Private Function IsExpectedItemOnlyDifference(ByVal itemKey As String, ByVal hasEntryItem As Boolean, ByVal hasRptItem As Boolean, ByVal entryGroupCal As Variant, ByVal rptGroupCal As Variant) As Boolean
    If hasEntryItem = hasRptItem Then Exit Function
    If IsEmpty(entryGroupCal) Or IsEmpty(rptGroupCal) Then Exit Function
    If CDbl(entryGroupCal) <> CDbl(rptGroupCal) Then Exit Function

    If itemKey = "(none)" Or IsWipItem(itemKey) Then
        IsExpectedItemOnlyDifference = True
    End If
End Function

Private Sub BuildAutoDescPairs(ByVal entryItemMap As Object, ByVal reportsItemMap As Object, ByRef mapEntryToReport As Object, ByRef mapReportToEntry As Object)
    Dim eKey As Variant
    For Each eKey In entryItemMap.Keys
        Dim eKeyText As String
        eKeyText = CStr(eKey)

        If reportsItemMap.Exists(eKeyText) Then GoTo NextEntryKey
        If eKeyText = "(none)" Or IsWipItem(eKeyText) Then GoTo NextEntryKey

        Dim eDesc As String
        eDesc = GetItemDescForMatch(entryItemMap(eKeyText))
        If Len(eDesc) = 0 Then GoTo NextEntryKey

        Dim bestRKey As String
        Dim bestScore As Double, secondScore As Double
        bestRKey = ""
        bestScore = -1#
        secondScore = -1#

        Dim rKey As Variant
        For Each rKey In reportsItemMap.Keys
            Dim rKeyText As String
            rKeyText = CStr(rKey)

            If mapReportToEntry.Exists(rKeyText) Then GoTo NextReportKey
            If entryItemMap.Exists(rKeyText) Then GoTo NextReportKey
            If rKeyText = "(none)" Or IsWipItem(rKeyText) Then GoTo NextReportKey

            Dim rDesc As String
            rDesc = GetItemDescForMatch(reportsItemMap(rKeyText))
            If Len(rDesc) = 0 Then GoTo NextReportKey

            Dim score As Double
            score = CalcDescSimilarity(eDesc, rDesc)

            If score > bestScore Then
                secondScore = bestScore
                bestScore = score
                bestRKey = rKeyText
            ElseIf score > secondScore Then
                secondScore = score
            End If
NextReportKey:
        Next rKey

        If Len(bestRKey) > 0 Then
            If bestScore >= DESC_MATCH_THRESHOLD Then
                If secondScore < 0# Or (bestScore - secondScore) >= DESC_MATCH_MARGIN Then
                    mapEntryToReport(eKeyText) = bestRKey
                    mapReportToEntry(bestRKey) = eKeyText
                End If
            End If
        End If
NextEntryKey:
    Next eKey
End Sub

Private Sub MarkMirrorPairsToSuppressEntryRows(ByVal entryItemMap As Object, ByVal reportsItemMap As Object, ByVal mapEntryToReport As Object, ByRef suppressEntryRows As Object)
    Dim entryOnly As Collection, reportsOnly As Collection
    Set entryOnly = New Collection
    Set reportsOnly = New Collection

    Dim eKey As Variant
    For Each eKey In entryItemMap.Keys
        Dim eKeyText As String
        eKeyText = CStr(eKey)

        If reportsItemMap.Exists(eKeyText) Then GoTo NextEntryKey
        If mapEntryToReport.Exists(eKeyText) Then GoTo NextEntryKey

        entryOnly.Add eKeyText
NextEntryKey:
    Next eKey

    Dim rKey As Variant
    For Each rKey In reportsItemMap.Keys
        Dim rKeyText As String
        rKeyText = CStr(rKey)

        If entryItemMap.Exists(rKeyText) Then GoTo NextReportKey

        Dim isMapped As Boolean
        isMapped = False
        Dim k As Variant
        For Each k In mapEntryToReport.Keys
            If StrComp(CStr(mapEntryToReport(k)), rKeyText, vbTextCompare) = 0 Then
                isMapped = True
                Exit For
            End If
        Next k

        If isMapped Then GoTo NextReportKey

        reportsOnly.Add rKeyText
NextReportKey:
    Next rKey

    If entryOnly.Count = 1 And reportsOnly.Count = 1 Then
        suppressEntryRows(CStr(entryOnly(1))) = True
    End If
End Sub

Private Function GetItemDescForMatch(ByVal itemRec As Object) As String
    If itemRec Is Nothing Then Exit Function
    If Not itemRec.Exists("descSet") Then Exit Function
    If itemRec("descSet") Is Nothing Then Exit Function

    GetItemDescForMatch = Trim$(SetToSample(itemRec("descSet"), 1))
End Function

Private Function CalcDescSimilarity(ByVal leftDesc As String, ByVal rightDesc As String) As Double
    Dim leftSet As Object, rightSet As Object
    Set leftSet = BuildDescTokenSet(leftDesc)
    Set rightSet = BuildDescTokenSet(rightDesc)

    If leftSet.Count = 0 Or rightSet.Count = 0 Then
        CalcDescSimilarity = 0#
        Exit Function
    End If

    Dim k As Variant
    Dim interCount As Long
    interCount = 0

    If leftSet.Count <= rightSet.Count Then
        For Each k In leftSet.Keys
            If rightSet.Exists(CStr(k)) Then interCount = interCount + 1
        Next k
    Else
        For Each k In rightSet.Keys
            If leftSet.Exists(CStr(k)) Then interCount = interCount + 1
        Next k
    End If

    Dim unionCount As Long
    unionCount = leftSet.Count + rightSet.Count - interCount
    If unionCount <= 0 Then
        CalcDescSimilarity = 0#
    Else
        CalcDescSimilarity = CDbl(interCount) / CDbl(unionCount)
    End If
End Function

Private Function BuildDescTokenSet(ByVal textValue As String) As Object
    Dim dict As Object
    Set dict = CreateObject("Scripting.Dictionary")

    Dim s As String
    s = UCase$(textValue)
    s = Replace$(s, vbTab, " ")
    s = Replace$(s, "(", " ")
    s = Replace$(s, ")", " ")
    s = Replace$(s, "/", " ")
    s = Replace$(s, "-", " ")
    s = Replace$(s, ".", " ")
    s = Replace$(s, ",", " ")

    Do While InStr(1, s, "  ", vbBinaryCompare) > 0
        s = Replace$(s, "  ", " ")
    Loop
    s = Trim$(s)

    If Len(s) > 0 Then
        Dim parts() As String
        parts = Split(s, " ")

        Dim i As Long
        For i = LBound(parts) To UBound(parts)
            Dim token As String
            token = Trim$(parts(i))
            If Len(token) >= 2 Then
                If Not IsDescStopToken(token) Then
                    If Not IsNumeric(token) Then dict(token) = True
                End If
            End If
        Next i
    End If

    Set BuildDescTokenSet = dict
End Function

Private Function IsDescStopToken(ByVal token As String) As Boolean
    Select Case token
        Case "PND", "REG", "KALENG", "GRAM", "PACK", "PACKING", "ASSORTED"
            IsDescStopToken = True
    End Select
End Function

Private Function SetToSample(ByVal dict As Object, ByVal maxItems As Long) As String
    Dim k As Variant
    Dim out As String
    Dim i As Long

    out = ""
    i = 0

    For Each k In dict.Keys
        If i > 0 Then out = out & "; "
        out = out & CStr(k)
        i = i + 1
        If i >= maxItems Then Exit For
    Next k

    If dict.Count > maxItems Then out = out & " ..."
    SetToSample = out
End Function

Private Function GetGroupCalDistinctCount(ByVal grp As Object) As Long
    If grp Is Nothing Then
        GetGroupCalDistinctCount = 0
    Else
        GetGroupCalDistinctCount = CLng(grp("calSet").Count)
    End If
End Function

Private Function GetGroupCalSum(ByVal grp As Object) As Variant
    If grp Is Nothing Then
        GetGroupCalSum = Empty
        Exit Function
    End If

    If CLng(grp("rowCount")) = 0 Then
        GetGroupCalSum = Empty
        Exit Function
    End If

    GetGroupCalSum = CDbl(grp("calSum"))
End Function

Private Function GetGroupItemDistinctCount(ByVal grp As Object) As Long
    If grp Is Nothing Then
        GetGroupItemDistinctCount = 0
    Else
        GetGroupItemDistinctCount = CLng(grp("itemMap").Count)
    End If
End Function

Private Function GetGroupMetricSum(ByVal grp As Object, ByVal metricKey As String) As Variant
    If grp Is Nothing Then
        GetGroupMetricSum = Empty
        Exit Function
    End If

    If grp("itemMap") Is Nothing Then
        GetGroupMetricSum = Empty
        Exit Function
    End If

    Dim total As Double
    total = 0#

    Dim hasValue As Boolean
    hasValue = False

    Dim itemKey As Variant
    For Each itemKey In grp("itemMap").Keys
        Dim itemRec As Object
        Set itemRec = grp("itemMap")(CStr(itemKey))

        If Not itemRec Is Nothing Then
            If itemRec.Exists(metricKey) Then
                total = total + CDbl(itemRec(metricKey))
                hasValue = True
            End If
        End If
    Next itemKey

    If hasValue Then
        GetGroupMetricSum = total
    Else
        GetGroupMetricSum = Empty
    End If
End Function

Private Function GetItemCalSum(ByVal itemRec As Object) As Variant
    If itemRec Is Nothing Then
        GetItemCalSum = Empty
    ElseIf CLng(itemRec("rowCount")) = 0 Then
        GetItemCalSum = Empty
    Else
        GetItemCalSum = CDbl(itemRec("calSum"))
    End If
End Function

Private Function CleanEntityValue(ByVal v As Variant) As String
    Dim s As String
    s = Trim$(CStr(v))
    If Len(s) = 0 Then
        CleanEntityValue = ""
        Exit Function
    End If

    If StrComp(s, "None", vbTextCompare) = 0 Or s = "-" Or s = "—" Then
        CleanEntityValue = ""
    Else
        CleanEntityValue = s
    End If
End Function

Public Sub SplitCompareToLineSheets()
    Dim wsCompare As Worksheet
    Set wsCompare = GetOrCreateSheet(ThisWorkbook, "Compare")

    Dim lastRow As Long, lastCol As Long
    lastRow = wsCompare.Cells(wsCompare.Rows.Count, "A").End(xlUp).Row
    lastCol = wsCompare.Cells(1, wsCompare.Columns.Count).End(xlToLeft).Column
    If lastRow < 1 Or lastCol < 1 Then Exit Sub

    Dim lines As Variant
    lines = Array("LINE09", "LINE18", "LINE19", "LINE20", "LINE21", "LINE22", "LINE23", "LINE24")

    Dim dataRange As Range
    Set dataRange = wsCompare.Range(wsCompare.Cells(1, 1), wsCompare.Cells(lastRow, lastCol))

    If wsCompare.AutoFilterMode Then
        On Error Resume Next
        wsCompare.ShowAllData
        On Error GoTo 0
    End If

    Dim i As Long
    For i = LBound(lines) To UBound(lines)
        Dim lineName As String
        lineName = CStr(lines(i))

        Dim wsLine As Worksheet
        Set wsLine = GetOrCreateSheet(ThisWorkbook, lineName)
        wsLine.Cells.Clear

        wsCompare.Rows(1).Copy Destination:=wsLine.Rows(1)

        dataRange.AutoFilter Field:=2, Criteria1:=lineName

        Dim vis As Range
        Set vis = Nothing
        On Error Resume Next
        If lastRow > 1 Then
            Set vis = dataRange.Offset(1, 0).Resize(lastRow - 1, lastCol).SpecialCells(xlCellTypeVisible)
        End If
        On Error GoTo 0

        If Not vis Is Nothing Then
            vis.Copy Destination:=wsLine.Cells(2, 1)
        End If

        wsLine.Columns("A:BV").EntireColumn.AutoFit
    Next i

    On Error Resume Next
    wsCompare.ShowAllData
    On Error GoTo 0
End Sub

Public Sub BuildDiffSheetFromCompare()
    Dim wsCompare As Worksheet
    Dim wsDiff As Worksheet
    Dim lastRow As Long
    Dim lastCol As Long
    Dim colDate As Long
    Dim cLine As Long
    Dim cShift As Long
    Dim cRegu As Long
    Dim cItem As Long
    Dim cKey As Long
    Dim statusCols As Collection
    Dim outRow As Long
    Dim r As Long
    Dim statusCol As Variant
    Dim statusText As String
    Dim statusHeader As String
    Dim metricName As String
    Dim deltaCol As Long

    Set wsCompare = GetOrCreateSheet(ThisWorkbook, "Compare")
    lastRow = wsCompare.Cells(wsCompare.Rows.Count, 1).End(xlUp).Row
    lastCol = wsCompare.Cells(1, wsCompare.Columns.Count).End(xlToLeft).Column
    If lastRow < 2 Or lastCol < 1 Then Exit Sub

    Set wsDiff = GetOrCreateSheet(ThisWorkbook, "Diff")
    wsDiff.Cells.Clear

    wsDiff.Range("A1").Value = "DateKey"
    wsDiff.Range("B1").Value = "LineKey"
    wsDiff.Range("C1").Value = "ShiftKey"
    wsDiff.Range("D1").Value = "ReguKey"
    wsDiff.Range("E1").Value = "ItemKey"
    wsDiff.Range("F1").Value = "Key"
    wsDiff.Range("G1").Value = "Metric"
    wsDiff.Range("H1").Value = "Status"
    wsDiff.Range("I1").Value = "Delta"

    colDate = FindHeaderColumn(wsCompare, 1, "DateKey")
    cLine = FindHeaderColumn(wsCompare, 1, "LineKey")
    cShift = FindHeaderColumn(wsCompare, 1, "ShiftKey")
    cRegu = FindHeaderColumn(wsCompare, 1, "ReguKey")
    cItem = FindHeaderColumn(wsCompare, 1, "ItemKey")
    cKey = FindHeaderColumn(wsCompare, 1, "Key")

    If colDate = 0 Then Exit Sub
    If cLine = 0 Then Exit Sub
    If cShift = 0 Then Exit Sub
    If cRegu = 0 Then Exit Sub
    If cItem = 0 Then Exit Sub
    If cKey = 0 Then Exit Sub

    Set statusCols = FindColumnsBySuffix(wsCompare, 1, "_Status")
    If statusCols.Count = 0 Then Exit Sub

    outRow = 2

    For r = 2 To lastRow
        For Each statusCol In statusCols
            statusText = Trim$(CStr(wsCompare.Cells(r, CLng(statusCol)).Value2))

            If ShouldIncludeDiffStatus(statusText) Then
                statusHeader = Trim$(CStr(wsCompare.Cells(1, CLng(statusCol)).Value2))
                metricName = Left$(statusHeader, Len(statusHeader) - Len("_Status"))
                deltaCol = FindHeaderColumn(wsCompare, 1, metricName & "_Delta")

                wsDiff.Cells(outRow, 1).Value = wsCompare.Cells(r, colDate).Value
                wsDiff.Cells(outRow, 2).Value = wsCompare.Cells(r, cLine).Value
                wsDiff.Cells(outRow, 3).Value = wsCompare.Cells(r, cShift).Value
                wsDiff.Cells(outRow, 4).Value = wsCompare.Cells(r, cRegu).Value
                wsDiff.Cells(outRow, 5).Value = wsCompare.Cells(r, cItem).Value
                wsDiff.Cells(outRow, 6).Value = wsCompare.Cells(r, cKey).Value
                wsDiff.Cells(outRow, 7).Value = metricName
                wsDiff.Cells(outRow, 8).Value = statusText

                If deltaCol > 0 Then
                    wsDiff.Cells(outRow, 9).Value = wsCompare.Cells(r, deltaCol).Value
                Else
                    wsDiff.Cells(outRow, 9).Value = Empty
                End If

                outRow = outRow + 1
            End If
        Next statusCol
    Next r

    wsDiff.Rows(1).Font.Bold = True
    wsDiff.Columns("A:I").EntireColumn.AutoFit
End Sub

Private Function ShouldIncludeDiffStatus(ByVal statusText As String) As Boolean
    Dim s As String
    s = LCase$(Trim$(statusText))

    If Len(s) = 0 Then
        ShouldIncludeDiffStatus = False
    ElseIf s = "ok" Or s = "noitem" Or s = "bothmissing" Or s = "expectedconsolidation" Or s = "autodescmatch" Then
        ShouldIncludeDiffStatus = False
    Else
        ShouldIncludeDiffStatus = True
    End If
End Function

Public Sub ApplyDifferenceHighlightingAll()
    Dim ws As Worksheet
    Set ws = GetOrCreateSheet(ThisWorkbook, "Compare")
    ApplyDifferenceHighlightingSheet ws

    Dim lines As Variant
    lines = Array("LINE09", "LINE18", "LINE19", "LINE20", "LINE21", "LINE22", "LINE23", "LINE24")

    Dim i As Long
    For i = LBound(lines) To UBound(lines)
        Set ws = GetOrCreateSheet(ThisWorkbook, CStr(lines(i)))
        ApplyDifferenceHighlightingSheet ws
    Next i
End Sub

Private Sub ApplyDifferenceHighlightingSheet(ByVal ws As Worksheet)
    Dim lastRow As Long, lastCol As Long
    lastRow = ws.Cells(ws.Rows.Count, 1).End(xlUp).Row
    lastCol = ws.Cells(1, ws.Columns.Count).End(xlToLeft).Column
    If lastRow < 2 Then Exit Sub

    Dim dataRange As Range
    Set dataRange = ws.Range(ws.Cells(2, 1), ws.Cells(lastRow, lastCol))
    dataRange.FormatConditions.Delete

    Dim statusCols As Collection
    Set statusCols = FindColumnsBySuffix(ws, 1, "_Status")

    Dim deltaCols As Collection
    Set deltaCols = FindColumnsBySuffix(ws, 1, "_Delta")

    Dim rowDiffFormula As String
    rowDiffFormula = ""

    Dim colNum As Variant
    For Each colNum In statusCols
        Dim colLetter As String
        colLetter = ColLetterFromNumber(CLng(colNum))
        If Len(rowDiffFormula) > 0 Then rowDiffFormula = rowDiffFormula & ","
        rowDiffFormula = rowDiffFormula & "AND($" & colLetter & "2<>""OK"",$" & colLetter & "2<>""NoItem"",$" & colLetter & "2<>""BothMissing"",$" & colLetter & "2<>""ExpectedConsolidation"",$" & colLetter & "2<>""AutoDescMatch"")"
    Next colNum

    If Len(rowDiffFormula) > 0 Then
        rowDiffFormula = "=OR(" & rowDiffFormula & ")"
        dataRange.FormatConditions.Add Type:=xlExpression, Formula1:=rowDiffFormula
        dataRange.FormatConditions(dataRange.FormatConditions.Count).Interior.Color = RGB(255, 235, 156)
    End If

    For Each colNum In statusCols
        Dim statusRange As Range
        Set statusRange = ws.Range(ws.Cells(2, CLng(colNum)), ws.Cells(lastRow, CLng(colNum)))

        AddEqColorRule statusRange, "OK", RGB(226, 239, 218)
        AddEqColorRule statusRange, "Mismatch", RGB(255, 199, 206)
        AddEqColorRule statusRange, "MissingInEntry", RGB(255, 242, 204)
        AddEqColorRule statusRange, "MissingInReports", RGB(255, 242, 204)
        AddEqColorRule statusRange, "AmbiguousEntry", RGB(252, 229, 205)
        AddEqColorRule statusRange, "AmbiguousReports", RGB(252, 229, 205)
        AddEqColorRule statusRange, "AmbiguousBoth", RGB(252, 229, 205)
        AddEqColorRule statusRange, "AmbiguousDesc", RGB(252, 229, 205)
        AddEqColorRule statusRange, "DifferentDesc", RGB(244, 204, 204)
        AddEqColorRule statusRange, "MissingDescInEntry", RGB(255, 242, 204)
        AddEqColorRule statusRange, "MissingDescInReports", RGB(255, 242, 204)
        AddEqColorRule statusRange, "ItemOnlyOneSide", RGB(255, 242, 204)
        AddEqColorRule statusRange, "ExpectedConsolidation", RGB(217, 234, 211)
        AddEqColorRule statusRange, "AutoDescMatch", RGB(198, 239, 206)
    Next colNum

    For Each colNum In deltaCols
        AddPositiveRule ws.Range(ws.Cells(2, CLng(colNum)), ws.Cells(lastRow, CLng(colNum))), RGB(255, 242, 204)
        AddNegativeRule ws.Range(ws.Cells(2, CLng(colNum)), ws.Cells(lastRow, CLng(colNum))), RGB(221, 235, 247)
    Next colNum
End Sub

Private Function FindColumnsBySuffix(ByVal ws As Worksheet, ByVal headerRow As Long, ByVal suffix As String) As Collection
    Dim out As New Collection
    Dim lastCol As Long
    lastCol = ws.Cells(headerRow, ws.Columns.Count).End(xlToLeft).Column

    Dim c As Long
    For c = 1 To lastCol
        Dim h As String
        h = Trim$(CStr(ws.Cells(headerRow, c).Value2))
        If Len(h) >= Len(suffix) Then
            If StrComp(Right$(h, Len(suffix)), suffix, vbTextCompare) = 0 Then
                out.Add c
            End If
        End If
    Next c

    Set FindColumnsBySuffix = out
End Function

Private Function GetCellValueOrEmpty(ByVal ws As Worksheet, ByVal rowIndex As Long, ByVal colIndex As Long) As Variant
    If colIndex <= 0 Then
        GetCellValueOrEmpty = Empty
    Else
        GetCellValueOrEmpty = ws.Cells(rowIndex, colIndex).Value2
    End If
End Function

Private Sub AddEqColorRule(ByVal rng As Range, ByVal textValue As String, ByVal colorValue As Long)
    rng.FormatConditions.Add Type:=xlCellValue, Operator:=xlEqual, Formula1:="=""" & textValue & """"
    rng.FormatConditions(rng.FormatConditions.Count).Interior.Color = colorValue
End Sub

Private Sub AddPositiveRule(ByVal rng As Range, ByVal colorValue As Long)
    rng.FormatConditions.Add Type:=xlCellValue, Operator:=xlGreater, Formula1:="=0"
    rng.FormatConditions(rng.FormatConditions.Count).Interior.Color = colorValue
End Sub

Private Sub AddNegativeRule(ByVal rng As Range, ByVal colorValue As Long)
    rng.FormatConditions.Add Type:=xlCellValue, Operator:=xlLess, Formula1:="=0"
    rng.FormatConditions(rng.FormatConditions.Count).Interior.Color = colorValue
End Sub

Private Function ColLetterFromNumber(ByVal colNum As Long) As String
    Dim n As Long
    Dim r As Long
    n = colNum
    ColLetterFromNumber = ""

    Do While n > 0
        r = (n - 1) Mod 26
        ColLetterFromNumber = Chr$(65 + r) & ColLetterFromNumber
        n = (n - 1) \ 26
    Loop
End Function

' -----------------------------
' Helpers: headers, parsing, normalization
' -----------------------------
Private Function FindHeaderColumn(ByVal ws As Worksheet, ByVal headerRow As Long, ByVal headerName As String) As Long
    Dim lastCol As Long
    lastCol = ws.Cells(headerRow, ws.Columns.Count).End(xlToLeft).Column

    Dim c As Long
    For c = 1 To lastCol
        Dim v As String
        v = Trim$(CStr(ws.Cells(headerRow, c).Value2))
        If StrComp(v, headerName, vbTextCompare) = 0 Then
            FindHeaderColumn = c
            Exit Function
        End If
    Next c

    FindHeaderColumn = 0
End Function

Private Function FindHeaderColumnAny(ByVal ws As Worksheet, ByVal headerRow As Long, ByVal aliases As Variant) As Long
    Dim a As Variant
    For Each a In aliases
        Dim col As Long
        col = FindHeaderColumn(ws, headerRow, CStr(a))
        If col > 0 Then
            FindHeaderColumnAny = col
            Exit Function
        End If
    Next a
    FindHeaderColumnAny = 0
End Function

Private Function FindGoodOutputKgColumn(ByVal ws As Worksheet, ByVal headerRow As Long, ByVal unitRow As Long) As Long
    Dim lastCol As Long
    lastCol = ws.Cells(headerRow, ws.Columns.Count).End(xlToLeft).Column

    Dim c As Long
    For c = 1 To lastCol
        Dim headerValue As String
        Dim unitValue As String
        headerValue = LCase$(Trim$(CStr(ws.Cells(headerRow, c).Value2)))
        unitValue = LCase$(Trim$(CStr(ws.Cells(unitRow, c).Value2)))

        If headerValue = "good output" And InStr(1, unitValue, "kg", vbTextCompare) > 0 Then
            FindGoodOutputKgColumn = c
            Exit Function
        End If
    Next c

    FindGoodOutputKgColumn = 0
End Function

Private Function ToDateKey(ByVal v As Variant) As String
    On Error GoTo Bad
    If IsEmpty(v) Or v = "" Then Exit Function

    If IsDate(v) Then
        ToDateKey = Format$(CDate(v), "yyyy-mm-dd")
        Exit Function
    End If

    ' Excel date serial
    If IsNumeric(v) Then
        ToDateKey = Format$(DateAdd("d", CLng(v) - 2, DateSerial(1900, 1, 1)), "yyyy-mm-dd")
        Exit Function
    End If

    ' Try parse strings: yyyy-mm-dd or dd/mm/yyyy
    Dim s As String
    s = Trim$(CStr(v))

    If s Like "####-##-##" Then
        ToDateKey = s
        Exit Function
    End If

    If s Like "#/#/####" Or s Like "##/##/####" Then
        Dim arr() As String
        arr = Split(s, "/")
        If UBound(arr) = 2 Then
            ToDateKey = arr(2) & "-" & Right$("0" & arr(1), 2) & "-" & Right$("0" & arr(0), 2)
            Exit Function
        End If
    End If

Bad:
    ToDateKey = ""
End Function

Private Function NormalizeLineEntry(ByVal v As Variant) As String
    Dim s As String
    s = UCase$(Trim$(CStr(v)))
    If Len(s) = 0 Then Exit Function

    Dim digits As String
    digits = ExtractDigitsAfterToken(s, "LINE")
    If Len(digits) > 0 Then
        NormalizeLineEntry = "LINE" & Right$("0" & CStr(CLng(digits)), 2)
    Else
        NormalizeLineEntry = s
    End If
End Function

Private Function NormalizeLineFromKodeMesin(ByVal v As Variant) As String
    Dim s As String
    s = UCase$(Trim$(CStr(v)))
    If Len(s) = 0 Then Exit Function

    Dim digits As String
    digits = ExtractDigitsAfterToken(s, "LINE")
    If Len(digits) > 0 Then
        NormalizeLineFromKodeMesin = "LINE" & Right$("0" & CStr(CLng(digits)), 2)
    Else
        NormalizeLineFromKodeMesin = s
    End If
End Function

Private Function NormalizeShiftEntry(ByVal v As Variant) As String
    Dim s As String
    s = Trim$(CStr(v))
    If Len(s) = 0 Then Exit Function
    If IsNumeric(s) Then
        NormalizeShiftEntry = CStr(CLng(s))
    Else
        NormalizeShiftEntry = s
    End If
End Function

Private Function NormalizeShiftReports(ByVal namaShift As Variant, ByVal kodeShift As Variant) As String
    Dim s As String
    s = LCase$(Trim$(CStr(namaShift)))

    Dim digits As String
    digits = ExtractDigits(s)
    If Len(digits) > 0 Then
        NormalizeShiftReports = CStr(CLng(digits))
        Exit Function
    End If

    Dim k As String
    k = UCase$(Trim$(CStr(kodeShift)))
    Select Case k
        Case "SHF0005": NormalizeShiftReports = "1"
        Case "SHF0006": NormalizeShiftReports = "2"
        Case "SHF0007": NormalizeShiftReports = "3"
        Case Else: NormalizeShiftReports = ""
    End Select
End Function

Private Function NormalizeReguEntry(ByVal v As Variant) As String
    Dim s As String
    s = UCase$(Trim$(CStr(v)))
    If Len(s) = 0 Then Exit Function

    ' Default mapping (edit here if needed)
    Select Case s
        Case "G": NormalizeReguEntry = "1"
        Case "H": NormalizeReguEntry = "2"
        Case "I": NormalizeReguEntry = "3"
        Case Else
            If IsNumeric(s) Then NormalizeReguEntry = CStr(CLng(s)) Else NormalizeReguEntry = s
    End Select
End Function

Private Function NormalizeReguReports(ByVal v As Variant) As String
    Dim s As String
    s = Trim$(CStr(v))
    If Len(s) = 0 Then Exit Function
    If IsNumeric(s) Then NormalizeReguReports = CStr(CLng(s)) Else NormalizeReguReports = s
End Function

Private Function ExtractDigitsAfterToken(ByVal s As String, ByVal token As String) As String
    Dim p As Long
    p = InStr(1, s, token, vbTextCompare)
    If p = 0 Then Exit Function

    Dim tail As String
    tail = Mid$(s, p + Len(token))
    ExtractDigitsAfterToken = ExtractDigits(tail)
End Function

Private Function ExtractDigits(ByVal s As String) As String
    Dim i As Long, ch As String, out As String
    out = ""
    For i = 1 To Len(s)
        ch = Mid$(s, i, 1)
        If ch >= "0" And ch <= "9" Then out = out & ch
    Next i
    ExtractDigits = out
End Function

Private Function TryToDouble(ByVal v As Variant, ByRef outNum As Double) As Boolean
    On Error GoTo Bad
    TryToDouble = False
    If IsEmpty(v) Or v = "" Then Exit Function

    If IsNumeric(v) Then
        outNum = CDbl(v)
        TryToDouble = True
        Exit Function
    End If

    Dim s As String
    s = Trim$(CStr(v))
    If Len(s) = 0 Or s = "-" Or s = "—" Then Exit Function

    s = Replace(s, ",", "")
    If IsNumeric(s) Then
        outNum = CDbl(s)
        TryToDouble = True
    End If
    Exit Function

Bad:
    TryToDouble = False
End Function

Private Function GetOrCreateSheet(ByVal wb As Workbook, ByVal name As String) As Worksheet
    On Error Resume Next
    Set GetOrCreateSheet = wb.Worksheets(name)
    On Error GoTo 0
    If GetOrCreateSheet Is Nothing Then
        Set GetOrCreateSheet = wb.Worksheets.Add(After:=wb.Worksheets(wb.Worksheets.Count))
        GetOrCreateSheet.Name = name
    End If
End Function

Private Function GetWorksheetByAliases(ByVal wb As Workbook, ByVal aliases As Variant) As Worksheet
    Dim sh As Worksheet
    Dim a As Variant
    Dim target As String

    For Each a In aliases
        target = NormalizeSheetName(CStr(a))
        For Each sh In wb.Worksheets
            If NormalizeSheetName(sh.Name) = target Then
                Set GetWorksheetByAliases = sh
                Exit Function
            End If
        Next sh
    Next a

    Set GetWorksheetByAliases = Nothing
End Function

Private Function NormalizeSheetName(ByVal rawName As String) As String
    Dim s As String
    s = rawName
    s = Replace(s, ChrW$(160), " ")
    s = Trim$(s)
    NormalizeSheetName = LCase$(s)
End Function

Private Function SheetNamesAsCsv(ByVal wb As Workbook) As String
    Dim sh As Worksheet
    Dim out As String
    out = ""

    For Each sh In wb.Worksheets
        If Len(out) > 0 Then out = out & ", "
        out = out & "[" & sh.Name & "]"
    Next sh

    SheetNamesAsCsv = out
End Function
