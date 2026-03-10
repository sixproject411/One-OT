Option Explicit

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

    colTanggal = FindHeaderColumn(ws, HEADER_ROW, "Tanggal")
    colLine = FindHeaderColumn(ws, HEADER_ROW, "Line")
    colShift = FindHeaderColumn(ws, HEADER_ROW, "Shift")
    colRegu = FindHeaderColumn(ws, HEADER_ROW, "Regu")
    colCal = FindHeaderColumn(ws, HEADER_ROW, "Calendar Time")
    colItem = FindHeaderColumn(ws, HEADER_ROW, "Item No.")
    colDesc = FindHeaderColumn(ws, HEADER_ROW, "Description")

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

        AddAgg dict, key, cal, itemVal, descVal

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

    colTrxTgl = FindHeaderColumn(ws, HEADER_ROW, "TrxTgl")
    colKodeMesin = FindHeaderColumn(ws, HEADER_ROW, "KodeMesin")
    colNamaShift = FindHeaderColumn(ws, HEADER_ROW, "NamaShift")
    colKodeShift = FindHeaderColumn(ws, HEADER_ROW, "KodeShift")
    colRegu = FindHeaderColumn(ws, HEADER_ROW, "Regu")
    colCal = FindHeaderColumn(ws, HEADER_ROW, "CalendarTime")
    colItem = FindHeaderColumn(ws, HEADER_ROW, "KodeItem")
    colDesc = FindHeaderColumn(ws, HEADER_ROW, "DescrItem")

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

        AddAgg dict, key, cal, itemVal, descVal

NextRow:
    Next r
End Sub

' -----------------------------
' Aggregation model (group + item split)
' dict(groupKey) = groupRec dictionary:
'   - "calSet"  : distinct calendar values for the group
'   - "itemMap" : dictionary(itemKey -> itemRec)
'   - "rowCount": total rows in source for this group
' itemRec dictionary:
'   - "descSet" : distinct descriptions for this item in this group
'   - "rowCount": total rows for this item in this group
' -----------------------------
Private Sub AddAgg(ByVal dict As Object, ByVal key As String, ByVal calVal As Variant, ByVal itemVal As String, ByVal descVal As String)
    Dim grp As Object
    Set grp = GetOrCreateGroupRec(dict, key)

    grp("rowCount") = CLng(grp("rowCount")) + 1

    Dim hasNum As Boolean
    Dim calNum As Double
    hasNum = TryToDouble(calVal, calNum)

    If hasNum Then
        grp("calSet")(CStr(calNum)) = True
    End If

    Dim itemKey As String
    itemKey = itemVal
    If Len(itemKey) = 0 Then itemKey = "(none)"

    Dim itemRec As Object
    Set itemRec = GetOrCreateItemRec(grp("itemMap"), itemKey)
    itemRec("rowCount") = CLng(itemRec("rowCount")) + 1
    If Len(descVal) > 0 Then itemRec("descSet")(descVal) = True
End Sub

Private Function CreateGroupRec() As Object
    Dim d As Object
    Set d = CreateObject("Scripting.Dictionary")
    d.Add "calSet", CreateObject("Scripting.Dictionary")
    d.Add "itemMap", CreateObject("Scripting.Dictionary")
    d.Add "rowCount", CLng(0)
    Set CreateGroupRec = d
End Function

Private Function CreateItemRec() As Object
    Dim d As Object
    Set d = CreateObject("Scripting.Dictionary")
    d.Add "descSet", CreateObject("Scripting.Dictionary")
    d.Add "rowCount", CLng(0)
    Set CreateItemRec = d
End Function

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
    ws.Range("F1").Value = "Entry_CalendarTime"
    ws.Range("G1").Value = "Reports_CalendarTime"
    ws.Range("H1").Value = "Delta"
    ws.Range("I1").Value = "Entry_GroupCalDistinct"
    ws.Range("J1").Value = "Reports_GroupCalDistinct"
    ws.Range("K1").Value = "CalendarStatus"
    ws.Range("L1").Value = "Entry_Item"
    ws.Range("M1").Value = "Entry_DescCount"
    ws.Range("N1").Value = "Entry_DescSample"
    ws.Range("O1").Value = "Reports_Item"
    ws.Range("P1").Value = "Reports_DescCount"
    ws.Range("Q1").Value = "Reports_DescSample"
    ws.Range("R1").Value = "DescStatus"
    ws.Range("S1").Value = "Key"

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

        Dim entryCal As Variant, rptCal As Variant
        Dim entryUniq As Long, rptUniq As Long
        entryCal = GetGroupCalMax(eGrp)
        rptCal = GetGroupCalMax(rGrp)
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

            Dim entryItemDisplay As String, reportsItemDisplay As String
            Dim entryDescCount As Long, reportsDescCount As Long
            Dim entryDescSample As String, reportsDescSample As String

            entryItemDisplay = ""
            reportsItemDisplay = ""
            entryDescCount = 0
            reportsDescCount = 0
            entryDescSample = ""
            reportsDescSample = ""

            If Not eItemRec Is Nothing Then
                If CStr(itemKey) <> "(none)" Then entryItemDisplay = CStr(itemKey)
                entryDescCount = CLng(eItemRec("descSet").Count)
                entryDescSample = SetToSample(eItemRec("descSet"), 3)
            End If

            If Not rItemRec Is Nothing Then
                If CStr(itemKey) <> "(none)" Then reportsItemDisplay = CStr(itemKey)
                reportsDescCount = CLng(rItemRec("descSet").Count)
                reportsDescSample = SetToSample(rItemRec("descSet"), 3)
            End If

            ws.Cells(rowOut, 1).Value = parts(0)
            ws.Cells(rowOut, 2).Value = parts(1)
            ws.Cells(rowOut, 3).Value = parts(2)
            ws.Cells(rowOut, 4).Value = parts(3)
            ws.Cells(rowOut, 5).Value = CStr(itemKey)

            ws.Cells(rowOut, 6).Value = entryCal
            ws.Cells(rowOut, 7).Value = rptCal
            If IsEmpty(entryCal) Or IsEmpty(rptCal) Then
                ws.Cells(rowOut, 8).Value = Empty
            Else
                ws.Cells(rowOut, 8).Value = CDbl(entryCal) - CDbl(rptCal)
            End If

            ws.Cells(rowOut, 9).Value = entryUniq
            ws.Cells(rowOut, 10).Value = rptUniq
            ws.Cells(rowOut, 11).Value = BuildStatus(entryCal, rptCal, entryUniq, rptUniq)
            ws.Cells(rowOut, 12).Value = entryItemDisplay
            ws.Cells(rowOut, 13).Value = entryDescCount
            ws.Cells(rowOut, 14).Value = entryDescSample
            ws.Cells(rowOut, 15).Value = reportsItemDisplay
            ws.Cells(rowOut, 16).Value = reportsDescCount
            ws.Cells(rowOut, 17).Value = reportsDescSample
            ws.Cells(rowOut, 18).Value = BuildDescStatus(CStr(itemKey), entryItemDisplay, entryDescCount, reportsItemDisplay, reportsDescCount, entryDescSample, reportsDescSample)
            ws.Cells(rowOut, 19).Value = CStr(k)

            rowOut = rowOut + 1
        Next itemKey
    Next k

    ws.Rows(1).Font.Bold = True
    ws.Columns("A:S").EntireColumn.AutoFit
End Sub

Private Function BuildStatus(ByVal entryCal As Variant, ByVal rptCal As Variant, ByVal entryUniq As Long, ByVal rptUniq As Long) As String
    If IsEmpty(entryCal) And IsEmpty(rptCal) Then
        BuildStatus = "BothMissing"
    ElseIf IsEmpty(entryCal) Then
        BuildStatus = "MissingInEntry"
    ElseIf IsEmpty(rptCal) Then
        BuildStatus = "MissingInReports"
    ElseIf entryUniq > 1 Or rptUniq > 1 Then
        BuildStatus = "Ambiguous"
    ElseIf CDbl(entryCal) = CDbl(rptCal) Then
        BuildStatus = "OK"
    Else
        BuildStatus = "Mismatch"
    End If
End Function

Private Function BuildDescStatus(ByVal itemKey As String, ByVal entryItem As String, ByVal entryDescCount As Long, ByVal rptItem As String, ByVal rptDescCount As Long, ByVal entryDescSample As String, ByVal rptDescSample As String) As String
    Dim hasEntryItem As Boolean, hasRptItem As Boolean
    hasEntryItem = (Len(entryItem) > 0)
    hasRptItem = (Len(rptItem) > 0)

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

Private Function GetGroupCalMax(ByVal grp As Object) As Variant
    If grp Is Nothing Then
        GetGroupCalMax = Empty
        Exit Function
    End If

    Dim calSet As Object
    Set calSet = grp("calSet")

    If calSet.Count = 0 Then
        GetGroupCalMax = Empty
        Exit Function
    End If

    Dim k As Variant
    Dim hasVal As Boolean
    Dim maxV As Double

    hasVal = False
    For Each k In calSet.Keys
        Dim n As Double
        If TryToDouble(CStr(k), n) Then
            If (Not hasVal) Or n > maxV Then
                maxV = n
                hasVal = True
            End If
        End If
    Next k

    If hasVal Then
        GetGroupCalMax = maxV
    Else
        GetGroupCalMax = Empty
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

        wsLine.Columns("A:S").EntireColumn.AutoFit
    Next i

    On Error Resume Next
    wsCompare.ShowAllData
    On Error GoTo 0
End Sub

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
