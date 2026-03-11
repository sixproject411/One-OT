Attribute VB_Name = "modLhpPivot"
Option Explicit

Public Sub RefreshPivot()
    Dim wbSrc As Workbook
    Dim wsSrc As Worksheet
    Dim wsCfg As Worksheet
    Dim wsOut As Worksheet

    Set wsCfg = ThisWorkbook.Worksheets(CFG_SHEET_NAME)
    Set wsOut = ThisWorkbook.Worksheets(OUT_SHEET_NAME)

    Dim srcPath As String
    srcPath = GetSourcePath(wsCfg)
    If Len(srcPath) = 0 Then
        MsgBox "Config!" & CFG_SOURCE_PATH_CELL & " (SourceFilePath) masih kosong.", vbExclamation
        Exit Sub
    End If

    Dim monthKey As String
    monthKey = GetMonthKey(wsCfg)

    Dim weekMode As String
    weekMode = GetWeekMode(wsCfg)

    Dim customEndDaysText As String
    customEndDaysText = GetCustomEndDaysText(wsCfg)

    Dim showP As Boolean
    showP = GetShowP(wsCfg)

    Dim showYtd As Boolean
    showYtd = GetShowYtd(wsCfg)

    Application.ScreenUpdating = False
    Application.EnableEvents = False
    Application.Calculation = xlCalculationManual

    On Error GoTo CleanFail

    Set wbSrc = Workbooks.Open(Filename:=srcPath, ReadOnly:=True, UpdateLinks:=0, IgnoreReadOnlyRecommended:=True)
    On Error Resume Next
    Set wsSrc = wbSrc.Worksheets(SRC_SHEET_NAME)
    On Error GoTo CleanFail

    If wsSrc Is Nothing Then
        MsgBox "Sheet '" & SRC_SHEET_NAME & "' tidak ditemukan di file sumber.", vbCritical
        GoTo CleanExit
    End If

    If Not ValidateSourceHeaders(wsSrc) Then
        MsgBox "Header '" & SRC_SHEET_NAME & "' tidak sesuai. Pastikan A1/B1/D1/E1/G1 = Tgl/Line/Item No/Description/Actual Qty.", vbCritical
        GoTo CleanExit
    End If

    Dim lastRowA As Long
    Dim lastRowD As Long
    Dim lastRow As Long

    lastRowA = wsSrc.Cells(wsSrc.Rows.Count, "A").End(xlUp).Row
    lastRowD = wsSrc.Cells(wsSrc.Rows.Count, "D").End(xlUp).Row
    lastRow = lastRowA
    If lastRowD > lastRow Then lastRow = lastRowD

    If lastRow < 4 Then
        MsgBox "Tidak ada data (baris < 4).", vbInformation
        GoTo CleanExit
    End If

    Dim data As Variant
    data = wsSrc.Range("A4:G" & CStr(lastRow)).Value2

    Dim groups As Object
    Set groups = CreateObject("Scripting.Dictionary")

    Dim monthCounts As Object
    Set monthCounts = CreateObject("Scripting.Dictionary")

    Dim i As Long
    For i = 1 To UBound(data, 1)
        Dim dateKey As String
        dateKey = ParseDateKey(data(i, 1))
        If Len(dateKey) = 0 Then GoTo NextRow

        Dim lineLabel As String
        lineLabel = ParseLineLabel(data(i, 2))
        If Len(lineLabel) = 0 Then GoTo NextRow

        Dim itemNo As String
        itemNo = NormalizeText(data(i, 4))
        If Len(itemNo) = 0 Then GoTo NextRow

        Dim itemDesc As String
        itemDesc = NormalizeText(data(i, 5))
        If Len(itemDesc) = 0 Then GoTo NextRow

        Dim actualQty As Double
        Dim hasActual As Boolean
        hasActual = TryParseDouble(data(i, 7), actualQty)

        Dim mk As String
        mk = Left$(dateKey, 7)
        If monthCounts.Exists(mk) Then
            monthCounts(mk) = monthCounts(mk) + 1
        Else
            monthCounts.Add mk, 1
        End If

        Dim groupKey As String
        groupKey = lineLabel & "|" & itemNo & "|" & itemDesc

        Dim byDate As Object
        If groups.Exists(groupKey) Then
            Set byDate = groups(groupKey)
        Else
            Set byDate = CreateObject("Scripting.Dictionary")
            groups.Add groupKey, byDate
        End If

        If hasActual Then
            If byDate.Exists(dateKey) Then
                byDate(dateKey) = CDbl(byDate(dateKey)) + actualQty
            Else
                byDate.Add dateKey, actualQty
            End If
        End If

NextRow:
    Next i

    If groups.Count = 0 Then
        MsgBox "Tidak ada baris valid yang bisa diproses (cek header/format data).", vbInformation
        GoTo CleanExit
    End If

    If Len(monthKey) = 0 Then monthKey = PickDominantMonth(monthCounts)
    If Not IsMonthKey(monthKey) Then
        MsgBox "MonthKey tidak valid. Gunakan format YYYY-MM (contoh 2026-02) atau kosongkan untuk auto.", vbExclamation
        GoTo CleanExit
    End If

    Dim y As Long
    Dim m As Long
    Dim lastDay As Long

    y = CLng(Left$(monthKey, 4))
    m = CLng(Mid$(monthKey, 6, 2))
    lastDay = Day(DateSerial(y, m + 1, 0))

    Dim dates() As Date
    Dim dateKeys() As String
    ReDim dates(1 To lastDay)
    ReDim dateKeys(1 To lastDay)

    Dim d As Long
    For d = 1 To lastDay
        dates(d) = DateSerial(y, m, d)
        dateKeys(d) = Format$(dates(d), "yyyy-mm-dd")
    Next d

    Dim periods As Collection
    Set periods = BuildPeriods(dates, weekMode, customEndDaysText)

    Dim colDefs As Collection
    Set colDefs = BuildColDefs(periods, showP, showYtd)

    Dim keys() As String
    keys = DictKeysToArray(groups)
    If UBound(keys) >= LBound(keys) Then
        QuickSortKeys keys, LBound(keys), UBound(keys)
    End If

    Dim keyCount As Long
    keyCount = UBound(keys) - LBound(keys) + 1

    Dim uniqueLineCount As Long
    uniqueLineCount = CountUniqueLinesFromKeys(keys)

    Dim outRows As Long
    Dim outCols As Long
    outRows = 3 + keyCount + uniqueLineCount + 1
    outCols = 3 + colDefs.Count

    Dim outArr() As Variant
    ReDim outArr(1 To outRows, 1 To outCols)

    outArr(1, 1) = "TGL"
    outArr(2, 1) = "HARI"
    outArr(3, 1) = "LINE"
    outArr(3, 2) = "ITEM NO"
    outArr(3, 3) = "ITEM"

    Dim c As Long
    For c = 1 To colDefs.Count
        Dim def As Variant
        def = colDefs(c)

        Dim kind As String
        kind = CStr(def(0))

        Dim outCol As Long
        outCol = 3 + c

        If kind = "date" Then
            Dim dayNum As Long
            dayNum = CLng(def(4))
            outArr(1, outCol) = dates(dayNum)
            outArr(2, outCol) = DayCode(dates(dayNum))
        Else
            outArr(1, outCol) = CStr(def(1))
            If kind = "grand" Then outArr(2, outCol) = "TOTAL"
        End If
    Next c

    Dim rOut As Long
    rOut = 4

    Dim lineAcc() As Double
    Dim grandAcc() As Double
    ReDim lineAcc(1 To colDefs.Count)
    ReDim grandAcc(1 To colDefs.Count)

    Dim prevLine As String
    prevLine = ""

    Dim kIdx As Long
    For kIdx = LBound(keys) To UBound(keys)
        Dim keyValue As String
        keyValue = keys(kIdx)

        Dim parts() As String
        parts = Split(keyValue, "|")

        Dim lineLbl As String
        Dim itNo As String
        Dim itDesc As String

        lineLbl = parts(0)
        itNo = parts(1)
        itDesc = parts(2)

        If Len(prevLine) > 0 And lineLbl <> prevLine Then
            WriteTotalRow outArr, rOut, colDefs.Count, lineAcc, "TOTAL"
            rOut = rOut + 1
            ResetAccumulator lineAcc
        End If

        outArr(rOut, 1) = lineLbl
        outArr(rOut, 2) = itNo
        outArr(rOut, 3) = itDesc

        Dim map As Object
        Set map = groups(keyValue)

        Dim pSum() As Double
        ReDim pSum(1 To periods.Count)

        Dim p As Long
        For p = 1 To periods.Count
            Dim pe As Variant
            pe = periods(p)

            Dim sd As Long
            Dim ed As Long
            sd = CLng(pe(0))
            ed = CLng(pe(1))

            Dim periodTotal As Double
            periodTotal = 0#

            For d = sd To ed
                Dim dk As String
                dk = dateKeys(d)
                If map.Exists(dk) Then periodTotal = periodTotal + CDbl(map(dk))
            Next d

            pSum(p) = periodTotal
        Next p

        Dim grand As Double
        grand = 0#
        For p = 1 To periods.Count
            grand = grand + pSum(p)
        Next p

        For c = 1 To colDefs.Count
            def = colDefs(c)
            kind = CStr(def(0))
            outCol = 3 + c

            Dim v As Variant
            v = ""

            If kind = "date" Then
                dayNum = CLng(def(4))
                dk = dateKeys(dayNum)
                If map.Exists(dk) Then
                    If CDbl(map(dk)) <> 0# Then v = CDbl(map(dk))
                End If
            ElseIf kind = "period" Then
                p = CLng(def(2))
                If pSum(p) <> 0# Then v = pSum(p)
            ElseIf kind = "ytd" Then
                p = CLng(def(2))
                Dim ytd As Double
                ytd = 0#

                Dim j As Long
                For j = 1 To p
                    ytd = ytd + pSum(j)
                Next j

                If ytd <> 0# Then v = ytd
            ElseIf kind = "grand" Then
                If grand <> 0# Then v = grand
            End If

            outArr(rOut, outCol) = v

            If IsNumeric(v) Then
                lineAcc(c) = lineAcc(c) + CDbl(v)
                grandAcc(c) = grandAcc(c) + CDbl(v)
            End If
        Next c

        prevLine = lineLbl
        rOut = rOut + 1
    Next kIdx

    If Len(prevLine) > 0 Then
        WriteTotalRow outArr, rOut, colDefs.Count, lineAcc, "TOTAL"
        rOut = rOut + 1
    End If

    WriteTotalRow outArr, rOut, colDefs.Count, grandAcc, "TOTAL SEMUA LINE"

    wsOut.Cells.Clear
    wsOut.Range("A1").Resize(outRows, outCols).Value2 = outArr

    ApplyDateHeaderFormats wsOut, colDefs
    ApplyTotalRowStyles wsOut, outRows, outCols
    FreezePivotPane wsOut

    MsgBox "Pivot selesai. MonthKey=" & monthKey & " (mode=" & weekMode & ", showP=" & CStr(showP) & ", showYTD=" & CStr(showYtd) & ")", vbInformation

CleanExit:
    On Error Resume Next
    If Not wbSrc Is Nothing Then wbSrc.Close SaveChanges:=False
    Application.Calculation = xlCalculationAutomatic
    Application.EnableEvents = True
    Application.ScreenUpdating = True
    Exit Sub

CleanFail:
    MsgBox "Error: " & Err.Description, vbCritical
    Resume CleanExit
End Sub
