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
Private Sub LoadEntryAgg(ByVal wb As Workbook, ByVal dict As Object)
    Dim ws As Worksheet
    Set ws = GetWorksheetByAliases(wb, Array("Entry"))
    If ws Is Nothing Then
        Err.Raise vbObjectError + 1100, , _
            "Entry sheet tidak ditemukan di workbook: " & wb.FullName & vbCrLf & _
            "Daftar sheet: " & SheetNamesAsCsv(wb)
    End If

    Const HEADER_ROW As Long = 4 ' 1-based row number in the sheet
    Dim colTanggal As Long, colLine As Long, colShift As Long, colRegu As Long, colCal As Long

    colTanggal = FindHeaderColumn(ws, HEADER_ROW, "Tanggal")
    colLine = FindHeaderColumn(ws, HEADER_ROW, "Line")
    colShift = FindHeaderColumn(ws, HEADER_ROW, "Shift")
    colRegu = FindHeaderColumn(ws, HEADER_ROW, "Regu")
    colCal = FindHeaderColumn(ws, HEADER_ROW, "Calendar Time")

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

        Dim cal As Variant
        cal = ws.Cells(r, colCal).Value2

        AddAgg dict, key, cal

NextRow:
    Next r
End Sub

' -----------------------------
' Load + aggregate Reports
' -----------------------------
Private Sub LoadReportsAgg(ByVal wb As Workbook, ByVal dict As Object)
    Dim ws As Worksheet
    Set ws = GetWorksheetByAliases(wb, Array("Sheet1", "Reports", "Report"))
    If ws Is Nothing Then
        Err.Raise vbObjectError + 1101, , _
            "Sheet Reports tidak ditemukan di workbook: " & wb.FullName & vbCrLf & _
            "Daftar sheet: " & SheetNamesAsCsv(wb)
    End If

    Const HEADER_ROW As Long = 1
    Dim colTrxTgl As Long, colKodeMesin As Long, colNamaShift As Long, colKodeShift As Long, colRegu As Long, colCal As Long

    colTrxTgl = FindHeaderColumn(ws, HEADER_ROW, "TrxTgl")
    colKodeMesin = FindHeaderColumn(ws, HEADER_ROW, "KodeMesin")
    colNamaShift = FindHeaderColumn(ws, HEADER_ROW, "NamaShift")
    colKodeShift = FindHeaderColumn(ws, HEADER_ROW, "KodeShift")
    colRegu = FindHeaderColumn(ws, HEADER_ROW, "Regu")
    colCal = FindHeaderColumn(ws, HEADER_ROW, "CalendarTime")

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

        Dim cal As Variant
        cal = ws.Cells(r, colCal).Value2

        AddAgg dict, key, cal

NextRow:
    Next r
End Sub

' -----------------------------
' Aggregation: Max(CalendarTime) + distinct count
' dict(key) = Array(maxValue As Double, distinctSet As Scripting.Dictionary, rowCount As Long)
' -----------------------------
Private Sub AddAgg(ByVal dict As Object, ByVal key As String, ByVal calVal As Variant)
    Dim hasNum As Boolean
    Dim calNum As Double
    hasNum = TryToDouble(calVal, calNum)

    Dim rec As Variant
    If Not dict.Exists(key) Then
        Dim distinctSet As Object
        Set distinctSet = CreateObject("Scripting.Dictionary")

        Dim maxV As Double
        If hasNum Then
            maxV = calNum
            distinctSet(CStr(calNum)) = True
        Else
            maxV = -1 ' sentinel for no numeric seen yet
        End If

        rec = Array(maxV, distinctSet, CLng(1))
        dict.Add key, rec
        Exit Sub
    End If

    rec = dict(key)
    rec(2) = CLng(rec(2)) + 1

    If hasNum Then
        If CDbl(rec(0)) < 0 Or calNum > CDbl(rec(0)) Then rec(0) = calNum
        Dim ds As Object
        Set ds = rec(1)
        ds(CStr(calNum)) = True
    End If

    dict(key) = rec
End Sub

' -----------------------------
' Output Compare sheet
' -----------------------------
Private Sub WriteCompare(ByVal dictEntry As Object, ByVal dictReports As Object)
    Dim ws As Worksheet
    Set ws = GetOrCreateSheet(ThisWorkbook, "Compare")

    ws.Cells.Clear

    ws.Range("A1").Value = "DateKey"
    ws.Range("B1").Value = "LineKey"
    ws.Range("C1").Value = "ShiftKey"
    ws.Range("D1").Value = "ReguKey"
    ws.Range("E1").Value = "Entry_CalendarTime"
    ws.Range("F1").Value = "Reports_CalendarTime"
    ws.Range("G1").Value = "Delta"
    ws.Range("H1").Value = "Entry_UniqueCount"
    ws.Range("I1").Value = "Reports_UniqueCount"
    ws.Range("J1").Value = "Status"
    ws.Range("K1").Value = "Key"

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

        ws.Cells(rowOut, 1).Value = parts(0)
        ws.Cells(rowOut, 2).Value = parts(1)
        ws.Cells(rowOut, 3).Value = parts(2)
        ws.Cells(rowOut, 4).Value = parts(3)

        Dim entryCal As Variant, rptCal As Variant
        Dim entryUniq As Long, rptUniq As Long

        entryCal = Empty: rptCal = Empty
        entryUniq = 0: rptUniq = 0

        If dictEntry.Exists(k) Then
            Dim recE As Variant
            recE = dictEntry(k)
            If CDbl(recE(0)) >= 0 Then entryCal = CDbl(recE(0))
            entryUniq = CLng(recE(1).Count)
        End If

        If dictReports.Exists(k) Then
            Dim recR As Variant
            recR = dictReports(k)
            If CDbl(recR(0)) >= 0 Then rptCal = CDbl(recR(0))
            rptUniq = CLng(recR(1).Count)
        End If

        ws.Cells(rowOut, 5).Value = entryCal
        ws.Cells(rowOut, 6).Value = rptCal

        If IsEmpty(entryCal) Or IsEmpty(rptCal) Then
            ws.Cells(rowOut, 7).Value = Empty
        Else
            ws.Cells(rowOut, 7).Value = CDbl(entryCal) - CDbl(rptCal)
        End If

        ws.Cells(rowOut, 8).Value = entryUniq
        ws.Cells(rowOut, 9).Value = rptUniq
        ws.Cells(rowOut, 10).Value = BuildStatus(entryCal, rptCal, entryUniq, rptUniq)
        ws.Cells(rowOut, 11).Value = CStr(k)

        rowOut = rowOut + 1
    Next k

    ws.Rows(1).Font.Bold = True
    ws.Columns("A:K").EntireColumn.AutoFit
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
