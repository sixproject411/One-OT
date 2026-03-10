Option Explicit

Private Const RATE_TOLERANCE As Double = 0.001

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

    WriteCompare dictEntry, dictReports
    SplitCompareToLineSheets
    ApplyDifferenceHighlightingAll

    MsgBox "Compare selesai dibuat di sheet: Compare", vbInformation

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
Private Sub AddAgg(ByVal dict As Object, ByVal key As String, ByVal calVal As Variant, ByVal itemVal As String, ByVal descVal As String, ByVal arVal As Variant, ByVal prVal As Variant, ByVal qrVal As Variant, ByVal oeeVal As Variant, ByVal sourceKind As String)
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
    d.Add "rowCount", CLng(0)
    Set CreateItemRec = d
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
    ws.Range("AL1").Value = "Key"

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

        Dim itemKey As Variant
        For Each itemKey In itemKeys.Keys
            Dim eItemRec As Object, rItemRec As Object
            Set eItemRec = Nothing
            Set rItemRec = Nothing

            If Not eGrp Is Nothing Then
                If eGrp("itemMap").Exists(CStr(itemKey)) Then Set eItemRec = eGrp("itemMap")(CStr(itemKey))
            End If
            If Not rGrp Is Nothing Then
                If rGrp("itemMap").Exists(CStr(itemKey)) Then Set rItemRec = rGrp("itemMap")(CStr(itemKey))
            End If

            Dim entryItemCal As Variant, rptItemCal As Variant
            Dim entryDescCount As Long, reportsDescCount As Long
            Dim entryDescSample As String, reportsDescSample As String
            Dim entryAR As Variant, reportsAR As Variant
            Dim entryPR As Variant, reportsPR As Variant
            Dim entryQR As Variant, reportsQR As Variant
            Dim entryOEE As Variant, reportsOEE As Variant
            Dim entryARCount As Long, reportsARCount As Long
            Dim entryPRCount As Long, reportsPRCount As Long
            Dim entryQRCount As Long, reportsQRCount As Long
            Dim entryOEECount As Long, reportsOEECount As Long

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
            End If

            If CStr(itemKey) = "(none)" Then
                entryAR = Empty: reportsAR = Empty
                entryPR = Empty: reportsPR = Empty
                entryQR = Empty: reportsQR = Empty
                entryOEE = Empty: reportsOEE = Empty
            End If

            ws.Cells(rowOut, 1).Value = parts(0)
            ws.Cells(rowOut, 2).Value = parts(1)
            ws.Cells(rowOut, 3).Value = parts(2)
            ws.Cells(rowOut, 4).Value = parts(3)
            ws.Cells(rowOut, 5).Value = CStr(itemKey)

            ws.Cells(rowOut, 6).Value = entryItemCal
            ws.Cells(rowOut, 7).Value = rptItemCal
            If IsEmpty(entryItemCal) Or IsEmpty(rptItemCal) Then
                ws.Cells(rowOut, 8).Value = Empty
            Else
                ws.Cells(rowOut, 8).Value = CDbl(entryItemCal) - CDbl(rptItemCal)
            End If

            ws.Cells(rowOut, 9).Value = BuildItemCalStatus(entryItemCal, rptItemCal)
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
            ws.Cells(rowOut, 21).Value = BuildDescStatus(CStr(itemKey), (Not eItemRec Is Nothing), entryDescCount, (Not rItemRec Is Nothing), reportsDescCount, entryDescSample, reportsDescSample)
            ws.Cells(rowOut, 22).Value = entryAR
            ws.Cells(rowOut, 23).Value = reportsAR
            ws.Cells(rowOut, 24).Value = BuildDelta(entryAR, reportsAR)
            ws.Cells(rowOut, 25).Value = BuildRateStatus(CStr(itemKey), entryAR, reportsAR, entryARCount, reportsARCount)
            ws.Cells(rowOut, 26).Value = entryPR
            ws.Cells(rowOut, 27).Value = reportsPR
            ws.Cells(rowOut, 28).Value = BuildDelta(entryPR, reportsPR)
            ws.Cells(rowOut, 29).Value = BuildRateStatus(CStr(itemKey), entryPR, reportsPR, entryPRCount, reportsPRCount)
            ws.Cells(rowOut, 30).Value = entryQR
            ws.Cells(rowOut, 31).Value = reportsQR
            ws.Cells(rowOut, 32).Value = BuildDelta(entryQR, reportsQR)
            ws.Cells(rowOut, 33).Value = BuildRateStatus(CStr(itemKey), entryQR, reportsQR, entryQRCount, reportsQRCount)
            ws.Cells(rowOut, 34).Value = entryOEE
            ws.Cells(rowOut, 35).Value = reportsOEE
            ws.Cells(rowOut, 36).Value = BuildDelta(entryOEE, reportsOEE)
            ws.Cells(rowOut, 37).Value = BuildRateStatus(CStr(itemKey), entryOEE, reportsOEE, entryOEECount, reportsOEECount)
            ws.Cells(rowOut, 38).Value = CStr(k)

            rowOut = rowOut + 1
        Next itemKey
    Next k

    ws.Rows(1).Font.Bold = True
    ws.Columns("A:AL").EntireColumn.AutoFit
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

        wsLine.Columns("A:AL").EntireColumn.AutoFit
    Next i

    On Error Resume Next
    wsCompare.ShowAllData
    On Error GoTo 0
End Sub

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

    Dim cItemStatus As Long, cGroupStatus As Long, cDescStatus As Long
    Dim cItemDelta As Long, cGroupDelta As Long
    Dim cArStatus As Long, cPrStatus As Long, cQrStatus As Long, cOeeStatus As Long
    Dim cArDelta As Long, cPrDelta As Long, cQrDelta As Long, cOeeDelta As Long

    cItemStatus = FindHeaderColumn(ws, 1, "ItemCalStatus")
    cGroupStatus = FindHeaderColumn(ws, 1, "GroupCalStatus")
    cDescStatus = FindHeaderColumn(ws, 1, "DescStatus")
    cItemDelta = FindHeaderColumn(ws, 1, "ItemDelta")
    cGroupDelta = FindHeaderColumn(ws, 1, "GroupDelta")
    cArStatus = FindHeaderColumn(ws, 1, "AR_Status")
    cPrStatus = FindHeaderColumn(ws, 1, "PR_Status")
    cQrStatus = FindHeaderColumn(ws, 1, "QR_Status")
    cOeeStatus = FindHeaderColumn(ws, 1, "OEE_Status")
    cArDelta = FindHeaderColumn(ws, 1, "AR_Delta")
    cPrDelta = FindHeaderColumn(ws, 1, "PR_Delta")
    cQrDelta = FindHeaderColumn(ws, 1, "QR_Delta")
    cOeeDelta = FindHeaderColumn(ws, 1, "OEE_Delta")

    If cItemStatus = 0 Or cGroupStatus = 0 Or cDescStatus = 0 Then Exit Sub

    Dim dataRange As Range
    Set dataRange = ws.Range(ws.Cells(2, 1), ws.Cells(lastRow, lastCol))

    dataRange.FormatConditions.Delete

    Dim colItemStatus As String, colGroupStatus As String, colDescStatus As String
    colItemStatus = ColLetterFromNumber(cItemStatus)
    colGroupStatus = ColLetterFromNumber(cGroupStatus)
    colDescStatus = ColLetterFromNumber(cDescStatus)

    ' Highlight entire row when any difference exists.
    Dim rowDiffFormula As String
    rowDiffFormula = "=OR($" & colItemStatus & "2<>""OK"",$" & colGroupStatus & "2<>""OK"",AND($" & colDescStatus & "2<>""OK"",$" & colDescStatus & "2<>""NoItem""))"
    If cArStatus > 0 Then rowDiffFormula = Left$(rowDiffFormula, Len(rowDiffFormula) - 1) & ",AND($" & ColLetterFromNumber(cArStatus) & "2<>""OK"",$" & ColLetterFromNumber(cArStatus) & "2<>""NoItem""))"
    If cPrStatus > 0 Then rowDiffFormula = Left$(rowDiffFormula, Len(rowDiffFormula) - 1) & ",AND($" & ColLetterFromNumber(cPrStatus) & "2<>""OK"",$" & ColLetterFromNumber(cPrStatus) & "2<>""NoItem""))"
    If cQrStatus > 0 Then rowDiffFormula = Left$(rowDiffFormula, Len(rowDiffFormula) - 1) & ",AND($" & ColLetterFromNumber(cQrStatus) & "2<>""OK"",$" & ColLetterFromNumber(cQrStatus) & "2<>""NoItem""))"
    If cOeeStatus > 0 Then rowDiffFormula = Left$(rowDiffFormula, Len(rowDiffFormula) - 1) & ",AND($" & ColLetterFromNumber(cOeeStatus) & "2<>""OK"",$" & ColLetterFromNumber(cOeeStatus) & "2<>""NoItem""))"
    dataRange.FormatConditions.Add Type:=xlExpression, Formula1:=rowDiffFormula
    dataRange.FormatConditions(dataRange.FormatConditions.Count).Interior.Color = RGB(255, 235, 156)

    ' Emphasize hard mismatches on item/group status cells.
    AddEqColorRule ws.Range(ws.Cells(2, cItemStatus), ws.Cells(lastRow, cItemStatus)), "Mismatch", RGB(255, 199, 206)
    AddEqColorRule ws.Range(ws.Cells(2, cGroupStatus), ws.Cells(lastRow, cGroupStatus)), "Mismatch", RGB(255, 199, 206)
    If cArStatus > 0 Then AddEqColorRule ws.Range(ws.Cells(2, cArStatus), ws.Cells(lastRow, cArStatus)), "Mismatch", RGB(255, 199, 206)
    If cPrStatus > 0 Then AddEqColorRule ws.Range(ws.Cells(2, cPrStatus), ws.Cells(lastRow, cPrStatus)), "Mismatch", RGB(255, 199, 206)
    If cQrStatus > 0 Then AddEqColorRule ws.Range(ws.Cells(2, cQrStatus), ws.Cells(lastRow, cQrStatus)), "Mismatch", RGB(255, 199, 206)
    If cOeeStatus > 0 Then AddEqColorRule ws.Range(ws.Cells(2, cOeeStatus), ws.Cells(lastRow, cOeeStatus)), "Mismatch", RGB(255, 199, 206)

    ' Missing one side.
    AddEqColorRule ws.Range(ws.Cells(2, cItemStatus), ws.Cells(lastRow, cItemStatus)), "MissingInEntry", RGB(255, 242, 204)
    AddEqColorRule ws.Range(ws.Cells(2, cItemStatus), ws.Cells(lastRow, cItemStatus)), "MissingInReports", RGB(255, 242, 204)
    AddEqColorRule ws.Range(ws.Cells(2, cGroupStatus), ws.Cells(lastRow, cGroupStatus)), "MissingInEntry", RGB(255, 242, 204)
    AddEqColorRule ws.Range(ws.Cells(2, cGroupStatus), ws.Cells(lastRow, cGroupStatus)), "MissingInReports", RGB(255, 242, 204)
    If cArStatus > 0 Then
        AddEqColorRule ws.Range(ws.Cells(2, cArStatus), ws.Cells(lastRow, cArStatus)), "MissingInEntry", RGB(255, 242, 204)
        AddEqColorRule ws.Range(ws.Cells(2, cArStatus), ws.Cells(lastRow, cArStatus)), "MissingInReports", RGB(255, 242, 204)
        AddEqColorRule ws.Range(ws.Cells(2, cArStatus), ws.Cells(lastRow, cArStatus)), "AmbiguousEntry", RGB(252, 229, 205)
        AddEqColorRule ws.Range(ws.Cells(2, cArStatus), ws.Cells(lastRow, cArStatus)), "AmbiguousReports", RGB(252, 229, 205)
        AddEqColorRule ws.Range(ws.Cells(2, cArStatus), ws.Cells(lastRow, cArStatus)), "AmbiguousBoth", RGB(252, 229, 205)
    End If
    If cPrStatus > 0 Then
        AddEqColorRule ws.Range(ws.Cells(2, cPrStatus), ws.Cells(lastRow, cPrStatus)), "MissingInEntry", RGB(255, 242, 204)
        AddEqColorRule ws.Range(ws.Cells(2, cPrStatus), ws.Cells(lastRow, cPrStatus)), "MissingInReports", RGB(255, 242, 204)
        AddEqColorRule ws.Range(ws.Cells(2, cPrStatus), ws.Cells(lastRow, cPrStatus)), "AmbiguousEntry", RGB(252, 229, 205)
        AddEqColorRule ws.Range(ws.Cells(2, cPrStatus), ws.Cells(lastRow, cPrStatus)), "AmbiguousReports", RGB(252, 229, 205)
        AddEqColorRule ws.Range(ws.Cells(2, cPrStatus), ws.Cells(lastRow, cPrStatus)), "AmbiguousBoth", RGB(252, 229, 205)
    End If
    If cQrStatus > 0 Then
        AddEqColorRule ws.Range(ws.Cells(2, cQrStatus), ws.Cells(lastRow, cQrStatus)), "MissingInEntry", RGB(255, 242, 204)
        AddEqColorRule ws.Range(ws.Cells(2, cQrStatus), ws.Cells(lastRow, cQrStatus)), "MissingInReports", RGB(255, 242, 204)
        AddEqColorRule ws.Range(ws.Cells(2, cQrStatus), ws.Cells(lastRow, cQrStatus)), "AmbiguousEntry", RGB(252, 229, 205)
        AddEqColorRule ws.Range(ws.Cells(2, cQrStatus), ws.Cells(lastRow, cQrStatus)), "AmbiguousReports", RGB(252, 229, 205)
        AddEqColorRule ws.Range(ws.Cells(2, cQrStatus), ws.Cells(lastRow, cQrStatus)), "AmbiguousBoth", RGB(252, 229, 205)
    End If
    If cOeeStatus > 0 Then
        AddEqColorRule ws.Range(ws.Cells(2, cOeeStatus), ws.Cells(lastRow, cOeeStatus)), "MissingInEntry", RGB(255, 242, 204)
        AddEqColorRule ws.Range(ws.Cells(2, cOeeStatus), ws.Cells(lastRow, cOeeStatus)), "MissingInReports", RGB(255, 242, 204)
        AddEqColorRule ws.Range(ws.Cells(2, cOeeStatus), ws.Cells(lastRow, cOeeStatus)), "AmbiguousEntry", RGB(252, 229, 205)
        AddEqColorRule ws.Range(ws.Cells(2, cOeeStatus), ws.Cells(lastRow, cOeeStatus)), "AmbiguousReports", RGB(252, 229, 205)
        AddEqColorRule ws.Range(ws.Cells(2, cOeeStatus), ws.Cells(lastRow, cOeeStatus)), "AmbiguousBoth", RGB(252, 229, 205)
    End If

    ' Description differences.
    AddEqColorRule ws.Range(ws.Cells(2, cDescStatus), ws.Cells(lastRow, cDescStatus)), "DifferentDesc", RGB(244, 204, 204)
    AddEqColorRule ws.Range(ws.Cells(2, cDescStatus), ws.Cells(lastRow, cDescStatus)), "AmbiguousDesc", RGB(252, 229, 205)
    AddEqColorRule ws.Range(ws.Cells(2, cDescStatus), ws.Cells(lastRow, cDescStatus)), "MissingDescInEntry", RGB(255, 242, 204)
    AddEqColorRule ws.Range(ws.Cells(2, cDescStatus), ws.Cells(lastRow, cDescStatus)), "MissingDescInReports", RGB(255, 242, 204)
    AddEqColorRule ws.Range(ws.Cells(2, cDescStatus), ws.Cells(lastRow, cDescStatus)), "ItemOnlyOneSide", RGB(255, 242, 204)

    ' Delta columns non-zero.
    If cItemDelta > 0 Then
        AddNonZeroRule ws.Range(ws.Cells(2, cItemDelta), ws.Cells(lastRow, cItemDelta)), RGB(255, 199, 206)
    End If
    If cGroupDelta > 0 Then
        AddNonZeroRule ws.Range(ws.Cells(2, cGroupDelta), ws.Cells(lastRow, cGroupDelta)), RGB(255, 199, 206)
    End If
    If cArDelta > 0 Then AddNonZeroRule ws.Range(ws.Cells(2, cArDelta), ws.Cells(lastRow, cArDelta)), RGB(255, 199, 206)
    If cPrDelta > 0 Then AddNonZeroRule ws.Range(ws.Cells(2, cPrDelta), ws.Cells(lastRow, cPrDelta)), RGB(255, 199, 206)
    If cQrDelta > 0 Then AddNonZeroRule ws.Range(ws.Cells(2, cQrDelta), ws.Cells(lastRow, cQrDelta)), RGB(255, 199, 206)
    If cOeeDelta > 0 Then AddNonZeroRule ws.Range(ws.Cells(2, cOeeDelta), ws.Cells(lastRow, cOeeDelta)), RGB(255, 199, 206)
End Sub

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

Private Sub AddNonZeroRule(ByVal rng As Range, ByVal colorValue As Long)
    rng.FormatConditions.Add Type:=xlCellValue, Operator:=xlNotEqual, Formula1:="=0"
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
