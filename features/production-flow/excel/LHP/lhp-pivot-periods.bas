Attribute VB_Name = "modLhpPivotPeriods"
Option Explicit

Public Function BuildPeriods(ByRef dates() As Date, ByVal mode As String, ByVal customEndDaysText As String) As Collection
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
            Dim endDay As Long
            endDay = ends(i)

            If endDay >= startDay Then
                periods.Add Array(startDay, endDay)
                startDay = endDay + 1
            End If
        Next i
    End If

    If mode = "auto" Or periods.Count = 0 Then
        Dim sd As Long
        sd = 1

        Dim d As Long
        For d = 1 To lastDay
            Dim isPeriodEnd As Boolean
            isPeriodEnd = (Weekday(dates(d), vbMonday) = 7) Or (d = lastDay)
            If isPeriodEnd Then
                periods.Add Array(sd, d)
                sd = d + 1
            End If
        Next d
    End If

    If periods.Count > 5 Then
        Dim mergedStart As Long
        Dim mergedEnd As Long

        mergedStart = CLng(periods(5)(0))
        mergedEnd = CLng(periods(periods.Count)(1))

        Dim limitedPeriods As New Collection
        Dim p As Long
        For p = 1 To 4
            limitedPeriods.Add periods(p)
        Next p
        limitedPeriods.Add Array(mergedStart, mergedEnd)

        Set periods = limitedPeriods
    End If

    Set BuildPeriods = periods
End Function

Public Function ParseEndDays(ByVal inputText As String, ByVal lastDay As Long) As Long()
    Dim parts() As String
    parts = Split(inputText, ",")

    Dim uniq As Object
    Set uniq = CreateObject("Scripting.Dictionary")

    Dim i As Long
    For i = LBound(parts) To UBound(parts)
        Dim token As String
        token = Trim$(parts(i))

        If Len(token) = 0 Then GoTo NextToken
        If Not IsNumeric(token) Then GoTo NextToken

        Dim n As Long
        n = CLng(token)
        If n < 1 Then GoTo NextToken
        If n > lastDay Then n = lastDay

        If Not uniq.Exists(CStr(n)) Then uniq.Add CStr(n), n
NextToken:
    Next i

    If Not uniq.Exists(CStr(lastDay)) Then uniq.Add CStr(lastDay), lastDay

    Dim arr() As Long
    ReDim arr(0 To uniq.Count - 1)

    Dim k As Variant
    Dim idx As Long
    idx = 0
    For Each k In uniq.Keys
        arr(idx) = CLng(uniq(k))
        idx = idx + 1
    Next k

    QuickSortLong arr, LBound(arr), UBound(arr)

    If UBound(arr) - LBound(arr) + 1 > 5 Then
        Dim outArr() As Long
        ReDim outArr(0 To 4)

        outArr(0) = arr(0)
        outArr(1) = arr(1)
        outArr(2) = arr(2)
        outArr(3) = arr(3)
        outArr(4) = lastDay

        ParseEndDays = outArr
    Else
        ParseEndDays = arr
    End If
End Function
