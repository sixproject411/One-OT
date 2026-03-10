Attribute VB_Name = "modLhpPivot"
Option Explicit

' Entry point: assign this to a button (Form Control)
Public Sub RefreshPivot()
    Dim wbSrc As Workbook
    Dim wsSrc As Worksheet
    Dim wsCfg As Worksheet
    Dim wsOut As Worksheet

    Set wsCfg = ThisWorkbook.Worksheets("Config")
    Set wsOut = ThisWorkbook.Worksheets("Pivot LHP")

    Dim srcPath As String
    srcPath = Trim$(CStr(wsCfg.Range("B1").Value2))
    If Len(srcPath) = 0 Then
        MsgBox "Config!B1 (SourceFilePath) masih kosong.", vbExclamation
        Exit Sub
    End If

    Dim monthKey As String
    monthKey = Trim$(CStr(wsCfg.Range("B2").Value2)) ' may be empty => auto

    Dim weekMode As String
    weekMode = LCase$(Trim$(CStr(wsCfg.Range("B3").Value2)))
    If weekMode <> "custom" Then weekMode = "auto"

    Dim customEndDaysText As String
    customEndDaysText = Trim$(CStr(wsCfg.Range("B4").Value2))

    Application.ScreenUpdating = False
    Application.EnableEvents = False
    Application.Calculation = xlCalculationManual

    On Error GoTo CleanFail

    Set wbSrc = Workbooks.Open(Filename:=srcPath, ReadOnly:=True, UpdateLinks:=0, IgnoreReadOnlyRecommended:=True)
    On Error Resume Next
    Set wsSrc = wbSrc.Worksheets("Input FG")
    On Error GoTo CleanFail
    If wsSrc Is Nothing Then
        MsgBox "Sheet 'Input FG' tidak ditemukan di file sumber.", vbCritical
        GoTo CleanExit
    End If

    ' Basic header validation
    If UCase$(Trim$(CStr(wsSrc.Range("A1").Value2))) <> "TGL" Then GoTo BadHeader
    If UCase$(Trim$(CStr(wsSrc.Range("B1").Value2))) <> "LINE" Then GoTo BadHeader
    If UCase$(Trim$(CStr(wsSrc.Range("D1").Value2))) <> "ITEM NO" Then GoTo BadHeader
    If UCase$(Trim$(CStr(wsSrc.Range("E1").Value2))) <> "DESCRIPTION" Then GoTo BadHeader
    If UCase$(Trim$(CStr(wsSrc.Range("G1").Value2))) <> "ACTUAL QTY" Then GoTo BadHeader

    ' Effective last row: do NOT use TOTAL column
    Dim lastRowA As Long, lastRowD As Long, lastRow As Long
    lastRowA = wsSrc.Cells(wsSrc.Rows.Count, "A").End(xlUp).Row
    lastRowD = wsSrc.Cells(wsSrc.Rows.Count, "D").End(xlUp).Row
    lastRow = lastRowA
    If lastRowD > lastRow Then lastRow = lastRowD

    If lastRow < 4 Then
        MsgBox "Tidak ada data (baris < 4).", vbInformation
        GoTo CleanExit
    End If

    ' Read only needed columns A..G, rows 4..lastRow into array
    Dim data As Variant
    data = wsSrc.Range("A4:G" & CStr(lastRow)).Value2

    ' Build cache: groupKey -> dateKey -> sumActual
    Dim groups As Object: Set groups = CreateObject("Scripting.Dictionary")
    Dim monthCounts As Object: Set monthCounts = CreateObject("Scripting.Dictionary")

    Dim i As Long
    For i = 1 To UBound(data, 1)
        Dim rawDate As Variant, rawLine As Variant, rawItem As Variant, rawDesc As Variant, rawActual As Variant
        rawDate = data(i, 1)   ' A
        rawLine = data(i, 2)   ' B
        rawItem = data(i, 4)   ' D
        rawDesc = data(i, 5)   ' E
        rawActual = data(i, 7) ' G

        Dim dateKey As String
        dateKey = ParseDateKey(rawDate)
        If Len(dateKey) = 0 Then GoTo NextRow

        Dim lineLabel As String
        lineLabel = ParseLineLabel(rawLine) ' "09"
        If Len(lineLabel) = 0 Then GoTo NextRow

        Dim itemNo As String
        itemNo = NormalizeText(rawItem)
        If Len(itemNo) = 0 Then GoTo NextRow

        Dim desc As String
        desc = NormalizeText(rawDesc)
        If Len(desc) = 0 Then GoTo NextRow

        Dim actualQty As Double
        Dim hasActual As Boolean
        hasActual = TryParseDouble(rawActual, actualQty)

        Dim mk As String
        mk = Left$(dateKey, 7)
        If monthCounts.Exists(mk) Then
            monthCounts(mk) = monthCounts(mk) + 1
        Else
            monthCounts.Add mk, 1
        End If

        Dim gk As String
        gk = lineLabel & "|" & itemNo & "|" & desc

        Dim byDate As Object
        If groups.Exists(gk) Then
            Set byDate = groups(gk)
        Else
            Set byDate = CreateObject("Scripting.Dictionary")
            groups.Add gk, byDate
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

    If Len(monthKey) = 0 Then
        monthKey = PickDominantMonth(monthCounts)
    End If

    If Not IsMonthKey(monthKey) Then
        MsgBox "MonthKey tidak valid. Gunakan format YYYY-MM (contoh 2026-02) atau kosongkan untuk auto.", vbExclamation
        GoTo CleanExit
    End If

    ' Build month date list
    Dim y As Long, m As Long, lastDay As Long
    y = CLng(Left$(monthKey, 4))
    m = CLng(Mid$(monthKey, 6, 2))
    lastDay = Day(DateSerial(y, m + 1, 0))

    Dim dates() As Date, dateKeys() As String
    ReDim dates(1 To lastDay)
    ReDim dateKeys(1 To lastDay)

    Dim d As Long
    For d = 1 To lastDay
        dates(d) = DateSerial(y, m, d)
        dateKeys(d) = Format$(dates(d), "yyyy-mm-dd")
    Next d

    ' Build period groups (max 5)
    Dim periods As Collection
    Set periods = BuildPeriods(dates, weekMode, customEndDaysText)

    ' Build output column definitions
    Dim colDefs As Collection
    Set colDefs = BuildColDefs(periods)

    ' Sort group keys
    Dim keys() As String
    keys = DictKeysToArray(groups)
    If UBound(keys) >= LBound(keys) Then
        QuickSortKeys keys, LBound(keys), UBound(keys)
    End If

    ' Build output array: 3 header rows + item rows + line totals + grand total
    Dim outRows As Long, outCols As Long
    Dim keyCount As Long
    keyCount = UBound(keys) - LBound(keys) + 1
    Dim uniqueLineCount As Long
    uniqueLineCount = CountUniqueLinesFromKeys(keys)
    outRows = 3 + keyCount + uniqueLineCount + 1
    outCols = 3 + colDefs.Count

    Dim outArr() As Variant
    ReDim outArr(1 To outRows, 1 To outCols)

    ' Header row 1
    outArr(1, 1) = "TGL"
    outArr(1, 2) = ""
    outArr(1, 3) = ""

    ' Header row 2
    outArr(2, 1) = "HARI"
    outArr(2, 2) = ""
    outArr(2, 3) = ""

    ' Header row 3
    outArr(3, 1) = "LINE"
    outArr(3, 2) = "ITEM NO"
    outArr(3, 3) = "ITEM"

    Dim c As Long
    For c = 1 To colDefs.Count
        Dim def As Variant
        def = colDefs(c) ' Array(kind, label, periodIndex, startDay, day)

        Dim kind As String
        kind = CStr(def(0))

        Dim outCol As Long
        outCol = 3 + c

        If kind = "date" Then
            Dim dayNum As Long
            dayNum = CLng(def(4))
            outArr(1, outCol) = dates(dayNum)
            outArr(2, outCol) = DayCode(dates(dayNum))
        ElseIf kind = "period" Or kind = "ytd" Or kind = "grand" Then
            outArr(1, outCol) = CStr(def(1))
            If kind = "grand" Then outArr(2, outCol) = "TOTAL"
        End If
    Next c

    ' Data rows + subtotal per line + grand total
    Dim rOut As Long
    rOut = 4

    Dim lineAcc() As Double
    ReDim lineAcc(1 To colDefs.Count)

    Dim grandAcc() As Double
    ReDim grandAcc(1 To colDefs.Count)

    Dim prevLine As String
    prevLine = ""

    Dim kIdx As Long
    For kIdx = LBound(keys) To UBound(keys)
        Dim k As String
        k = keys(kIdx)

        Dim parts() As String
        parts = Split(k, "|")

        Dim lineLbl As String: lineLbl = parts(0)
        Dim itNo As String: itNo = parts(1)
        Dim itDesc As String: itDesc = parts(2)

        If Len(prevLine) > 0 And lineLbl <> prevLine Then
            WriteTotalRow outArr, rOut, colDefs.Count, lineAcc, "TOTAL"
            rOut = rOut + 1
            ResetAccumulator lineAcc
        End If

        outArr(rOut, 1) = lineLbl
        outArr(rOut, 2) = itNo
        outArr(rOut, 3) = itDesc

        Dim map As Object
        Set map = groups(k)

        ' Precompute period sums
        Dim pSum() As Double
        ReDim pSum(1 To periods.Count)

        Dim p As Long
        For p = 1 To periods.Count
            Dim pe As Variant
            pe = periods(p) ' Array(startDay, endDay)

            Dim sd As Long: sd = CLng(pe(0))
            Dim ed As Long: ed = CLng(pe(1))

            Dim s As Double: s = 0#
            For d = sd To ed
                Dim dk As String
                dk = dateKeys(d)
                If map.Exists(dk) Then s = s + CDbl(map(dk))
            Next d
            pSum(p) = s
        Next p

        Dim grand As Double: grand = 0#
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
                Dim ytd As Double: ytd = 0#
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

    ' subtotal for last line
    If Len(prevLine) > 0 Then
        WriteTotalRow outArr, rOut, colDefs.Count, lineAcc, "TOTAL"
        rOut = rOut + 1
    End If

    ' grand total all lines
    WriteTotalRow outArr, rOut, colDefs.Count, grandAcc, "TOTAL SEMUA LINE"

    ' Write output in one shot
    wsOut.Cells.Clear
    wsOut.Range("A1").Resize(outRows, outCols).Value2 = outArr

    ' Date format for row 1 date columns
    For c = 1 To colDefs.Count
        def = colDefs(c)
        If CStr(def(0)) = "date" Then
            wsOut.Cells(1, 3 + c).NumberFormat = "d/m/yyyy"
        End If
    Next c

    ' Highlight TOTAL rows
    Dim rr As Long
    For rr = 4 To outRows
        Dim rowLabel As String
        rowLabel = CStr(wsOut.Cells(rr, 1).Value2)
        If rowLabel = "TOTAL" Or rowLabel = "TOTAL SEMUA LINE" Then
            With wsOut.Range(wsOut.Cells(rr, 1), wsOut.Cells(rr, outCols))
                .Font.Bold = True
                .Interior.Color = RGB(242, 242, 242)
            End With
        End If
        If rowLabel = "TOTAL SEMUA LINE" Then
            With wsOut.Range(wsOut.Cells(rr, 1), wsOut.Cells(rr, outCols))
                .Interior.Color = RGB(217, 217, 217)
            End With
        End If
    Next rr

    ' Freeze panes at D4 (keep top 3 rows and left 3 columns)
    wsOut.Activate
    wsOut.Range("D4").Select
    ActiveWindow.FreezePanes = True

    MsgBox "Pivot selesai. MonthKey=" & monthKey & " (mode=" & weekMode & ")", vbInformation

CleanExit:
    On Error Resume Next
    If Not wbSrc Is Nothing Then wbSrc.Close SaveChanges:=False
    Application.Calculation = xlCalculationAutomatic
    Application.EnableEvents = True
    Application.ScreenUpdating = True
    Exit Sub

BadHeader:
    MsgBox "Header 'Input FG' tidak sesuai. Pastikan A1/B1/D1/E1/G1 = Tgl/Line/Item No/Description/Actual Qty.", vbCritical
    GoTo CleanExit

CleanFail:
    MsgBox "Error: " & Err.Description, vbCritical
    Resume CleanExit
End Sub

Private Function NormalizeText(ByVal v As Variant) As String
    NormalizeText = Trim$(CStr(v))
End Function

Private Function ParseLineLabel(ByVal v As Variant) As String
    Dim s As String
    s = UCase$(Trim$(CStr(v)))

    Dim pos As Long
    pos = InStr(1, s, "LINE", vbTextCompare)
    If pos > 0 Then s = Mid$(s, pos)

    Dim n As Long
    n = ExtractFirstNumber(s)
    If n <= 0 Then
        ParseLineLabel = ""
    Else
        ParseLineLabel = Format$(n, "00")
    End If
End Function

Private Function ExtractFirstNumber(ByVal s As String) As Long
    Dim i As Long
    Dim ch As String
    Dim buf As String

    buf = ""
    For i = 1 To Len(s)
        ch = Mid$(s, i, 1)
        If ch Like "#" Then
            buf = buf & ch
        ElseIf Len(buf) > 0 Then
            Exit For
        End If
    Next i

    If Len(buf) = 0 Then
        ExtractFirstNumber = 0
    Else
        ExtractFirstNumber = CLng(buf)
    End If
End Function

Private Function ParseDateKey(ByVal v As Variant) As String
    On Error GoTo Fail

    If IsEmpty(v) Then GoTo Fail

    ' Numeric => Excel serial date
    If IsNumeric(v) Then
        Dim serial As Double
        serial = CDbl(v)
        If serial > 0 Then
            Dim dt As Date
            dt = DateSerial(1899, 12, 30) + serial
            ParseDateKey = Format$(dt, "yyyy-mm-dd")
            Exit Function
        End If
    End If

    ' Already Date
    If IsDate(v) Then
        ParseDateKey = Format$(CDate(v), "yyyy-mm-dd")
        Exit Function
    End If

    ' Text like 1-Feb-26
    Dim s As String
    s = Trim$(CStr(v))

    Dim parts() As String
    parts = Split(s, "-")
    If UBound(parts) = 2 Then
        Dim dd As Long: dd = CLng(parts(0))
        Dim mon As Long: mon = MonthFromAbbrev(parts(1))
        Dim yy As Long: yy = CLng(parts(2))
        Dim yyyy As Long
        If yy < 100 Then yyyy = 2000 + yy Else yyyy = yy

        If mon >= 1 And mon <= 12 And dd >= 1 And dd <= 31 Then
            ParseDateKey = Format$(DateSerial(yyyy, mon, dd), "yyyy-mm-dd")
            Exit Function
        End If
    End If

Fail:
    ParseDateKey = ""
End Function

Private Function MonthFromAbbrev(ByVal s As String) As Long
    s = LCase$(Trim$(s))
    Select Case Left$(s, 3)
        Case "jan": MonthFromAbbrev = 1
        Case "feb": MonthFromAbbrev = 2
        Case "mar": MonthFromAbbrev = 3
        Case "apr": MonthFromAbbrev = 4
        Case "may": MonthFromAbbrev = 5
        Case "jun": MonthFromAbbrev = 6
        Case "jul": MonthFromAbbrev = 7
        Case "aug": MonthFromAbbrev = 8
        Case "sep": MonthFromAbbrev = 9
        Case "oct": MonthFromAbbrev = 10
        Case "nov": MonthFromAbbrev = 11
        Case "dec": MonthFromAbbrev = 12
        Case Else: MonthFromAbbrev = 0
    End Select
End Function

Private Function TryParseDouble(ByVal v As Variant, ByRef outVal As Double) As Boolean
    On Error GoTo Fail

    If IsEmpty(v) Then GoTo Fail

    If IsNumeric(v) Then
        outVal = CDbl(v)
        TryParseDouble = True
        Exit Function
    End If

    Dim s As String
    s = Trim$(CStr(v))
    If Len(s) = 0 Or s = "-" Then GoTo Fail

    s = Replace$(s, ",", "")
    s = Replace$(s, " ", "")
    If Not IsNumeric(s) Then GoTo Fail

    outVal = CDbl(s)
    TryParseDouble = True
    Exit Function

Fail:
    TryParseDouble = False
End Function

Private Function DayCode(ByVal dt As Date) As String
    ' vbMonday: Monday=1 ... Sunday=7
    Select Case Weekday(dt, vbMonday)
        Case 1: DayCode = "SEN"
        Case 2: DayCode = "SEL"
        Case 3: DayCode = "RAB"
        Case 4: DayCode = "KAM"
        Case 5: DayCode = "JUM"
        Case 6: DayCode = "SAB"
        Case 7: DayCode = "MIN"
        Case Else: DayCode = ""
    End Select
End Function

Private Function PickDominantMonth(ByVal monthCounts As Object) As String
    Dim k As Variant
    Dim bestKey As String
    Dim bestCount As Long

    bestKey = ""
    bestCount = -1

    For Each k In monthCounts.Keys
        If CLng(monthCounts(k)) > bestCount Then
            bestCount = CLng(monthCounts(k))
            bestKey = CStr(k)
        End If
    Next k

    PickDominantMonth = bestKey
End Function

Private Function IsMonthKey(ByVal s As String) As Boolean
    IsMonthKey = False

    If Len(s) <> 7 Then Exit Function
    If Mid$(s, 5, 1) <> "-" Then Exit Function
    If Not IsNumeric(Left$(s, 4)) Then Exit Function
    If Not IsNumeric(Mid$(s, 6, 2)) Then Exit Function

    Dim y As Long, m As Long
    y = CLng(Left$(s, 4))
    m = CLng(Mid$(s, 6, 2))

    If y < 2000 Or y > 2100 Then Exit Function
    If m < 1 Or m > 12 Then Exit Function

    IsMonthKey = True
End Function

Private Function BuildPeriods(ByRef dates() As Date, ByVal mode As String, ByVal customEndDaysText As String) As Collection
    Dim lastDay As Long
    lastDay = UBound(dates)

    Dim periods As New Collection

    If mode = "custom" Then
        Dim ends() As Long
        ends = ParseEndDays(customEndDaysText, lastDay)

        Dim startDay As Long
        startDay = 1

        Dim i As Long
        For i = LBound(ends) To UBound(ends)
            Dim ed As Long
            ed = ends(i)
            If ed >= startDay Then
                periods.Add Array(startDay, ed)
                startDay = ed + 1
            End If
        Next i
    End If

    If mode = "auto" Or periods.Count = 0 Then
        Dim sd As Long
        sd = 1

        Dim d As Long
        For d = 1 To lastDay
            Dim isEnd As Boolean
            isEnd = (Weekday(dates(d), vbMonday) = 7) Or (d = lastDay)
            If isEnd Then
                periods.Add Array(sd, d)
                sd = d + 1
            End If
        Next d
    End If

    ' Cap to max 5: merge any beyond 5 into period 5
    If periods.Count > 5 Then
        Dim mergedStart As Long, mergedEnd As Long
        mergedStart = CLng(periods(5)(0))
        mergedEnd = CLng(periods(periods.Count)(1))

        Dim newPeriods As New Collection
        Dim p As Long
        For p = 1 To 4
            newPeriods.Add periods(p)
        Next p
        newPeriods.Add Array(mergedStart, mergedEnd)
        Set periods = newPeriods
    End If

    Set BuildPeriods = periods
End Function

Private Function ParseEndDays(ByVal s As String, ByVal lastDay As Long) As Long()
    Dim parts() As String
    parts = Split(s, ",")

    Dim tmp As Object
    Set tmp = CreateObject("Scripting.Dictionary")

    Dim i As Long
    For i = LBound(parts) To UBound(parts)
        Dim t As String
        t = Trim$(parts(i))

        If Len(t) = 0 Then GoTo NextPart
        If Not IsNumeric(t) Then GoTo NextPart

        Dim n As Long
        n = CLng(t)
        If n < 1 Then GoTo NextPart
        If n > lastDay Then n = lastDay

        If Not tmp.Exists(CStr(n)) Then tmp.Add CStr(n), n
NextPart:
    Next i

    ' Always include last day
    If Not tmp.Exists(CStr(lastDay)) Then tmp.Add CStr(lastDay), lastDay

    Dim arr() As Long
    ReDim arr(0 To tmp.Count - 1)

    Dim k As Variant
    Dim idx As Long
    idx = 0
    For Each k In tmp.Keys
        arr(idx) = CLng(tmp(k))
        idx = idx + 1
    Next k

    QuickSortLong arr, LBound(arr), UBound(arr)

    ' Keep at most 5 ends: first 4 + lastDay
    If UBound(arr) - LBound(arr) + 1 > 5 Then
        Dim out() As Long
        ReDim out(0 To 4)
        out(0) = arr(0)
        out(1) = arr(1)
        out(2) = arr(2)
        out(3) = arr(3)
        out(4) = lastDay
        ParseEndDays = out
    Else
        ParseEndDays = arr
    End If
End Function

Private Function BuildColDefs(ByVal periods As Collection) As Collection
    ' Each colDef: Array(kind, label, periodIndex, startDay, day)
    ' kind: date/period/ytd/grand
    Dim defs As New Collection

    Dim p As Long
    For p = 1 To periods.Count
        Dim pe As Variant
        pe = periods(p)

        Dim sd As Long, ed As Long
        sd = CLng(pe(0))
        ed = CLng(pe(1))

        Dim d As Long
        For d = sd To ed
            defs.Add Array("date", "", p, sd, d)
        Next d

        defs.Add Array("period", "P" & CStr(p), p, sd, 0)
        defs.Add Array("ytd", "YTD P" & CStr(p), p, sd, 0)
    Next p

    defs.Add Array("grand", "GRAND", 0, 0, 0)
    Set BuildColDefs = defs
End Function

Private Function DictKeysToArray(ByVal dict As Object) As String()
    Dim arr() As String
    ReDim arr(0 To dict.Count - 1)

    Dim i As Long
    i = 0

    Dim k As Variant
    For Each k In dict.Keys
        arr(i) = CStr(k)
        i = i + 1
    Next k

    DictKeysToArray = arr
End Function

Private Function CountUniqueLinesFromKeys(ByRef keys() As String) As Long
    Dim count As Long
    count = 0

    Dim prevLine As String
    prevLine = ""

    Dim i As Long
    For i = LBound(keys) To UBound(keys)
        Dim parts() As String
        parts = Split(keys(i), "|")
        Dim lineLbl As String
        lineLbl = parts(0)
        If lineLbl <> prevLine Then
            count = count + 1
            prevLine = lineLbl
        End If
    Next i

    CountUniqueLinesFromKeys = count
End Function

Private Sub ResetAccumulator(ByRef acc() As Double)
    Dim i As Long
    For i = LBound(acc) To UBound(acc)
        acc(i) = 0#
    Next i
End Sub

Private Sub WriteTotalRow(ByRef outArr As Variant, ByVal targetRow As Long, ByVal colDefCount As Long, ByRef acc() As Double, ByVal label As String)
    outArr(targetRow, 1) = label
    outArr(targetRow, 2) = ""
    outArr(targetRow, 3) = ""

    Dim c As Long
    For c = 1 To colDefCount
        If acc(c) <> 0# Then
            outArr(targetRow, 3 + c) = acc(c)
        Else
            outArr(targetRow, 3 + c) = ""
        End If
    Next c
End Sub

Private Sub QuickSortKeys(ByRef arr() As String, ByVal first As Long, ByVal last As Long)
    Dim i As Long, j As Long
    Dim pivot As String, tmp As String

    i = first
    j = last
    pivot = arr((first + last) \ 2)

    Do While i <= j
        Do While CompareKey(arr(i), pivot) < 0
            i = i + 1
        Loop
        Do While CompareKey(arr(j), pivot) > 0
            j = j - 1
        Loop
        If i <= j Then
            tmp = arr(i)
            arr(i) = arr(j)
            arr(j) = tmp
            i = i + 1
            j = j - 1
        End If
    Loop

    If first < j Then QuickSortKeys arr, first, j
    If i < last Then QuickSortKeys arr, i, last
End Sub

Private Function CompareKey(ByVal a As String, ByVal b As String) As Long
    Dim pa() As String, pb() As String
    pa = Split(a, "|")
    pb = Split(b, "|")

    Dim la As Long, lb As Long
    la = CLng(pa(0))
    lb = CLng(pb(0))

    If la <> lb Then
        CompareKey = Sgn(la - lb)
        Exit Function
    End If

    Dim c As Long
    c = StrComp(pa(1), pb(1), vbTextCompare)
    If c <> 0 Then
        CompareKey = c
        Exit Function
    End If

    CompareKey = StrComp(pa(2), pb(2), vbTextCompare)
End Function

Private Sub QuickSortLong(ByRef arr() As Long, ByVal first As Long, ByVal last As Long)
    Dim i As Long, j As Long
    Dim pivot As Long, tmp As Long

    i = first
    j = last
    pivot = arr((first + last) \ 2)

    Do While i <= j
        Do While arr(i) < pivot
            i = i + 1
        Loop
        Do While arr(j) > pivot
            j = j - 1
        Loop
        If i <= j Then
            tmp = arr(i)
            arr(i) = arr(j)
            arr(j) = tmp
            i = i + 1
            j = j - 1
        End If
    Loop

    If first < j Then QuickSortLong arr, first, j
    If i < last Then QuickSortLong arr, i, last
End Sub
