Attribute VB_Name = "modLhpPivotParse"
Option Explicit

Public Function NormalizeText(ByVal v As Variant) As String
    NormalizeText = Trim$(CStr(v))
End Function

Public Function ParseLineLabel(ByVal v As Variant) As String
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

Public Function ParseDateKey(ByVal v As Variant) As String
    On Error GoTo Fail

    If IsEmpty(v) Then GoTo Fail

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

    If IsDate(v) Then
        ParseDateKey = Format$(CDate(v), "yyyy-mm-dd")
        Exit Function
    End If

    Dim s As String
    s = Trim$(CStr(v))

    Dim parts() As String
    parts = Split(s, "-")
    If UBound(parts) = 2 Then
        Dim dd As Long
        Dim mon As Long
        Dim yy As Long
        Dim yyyy As Long

        dd = CLng(parts(0))
        mon = MonthFromAbbrev(parts(1))
        yy = CLng(parts(2))

        If yy < 100 Then
            yyyy = 2000 + yy
        Else
            yyyy = yy
        End If

        If mon >= 1 And mon <= 12 And dd >= 1 And dd <= 31 Then
            ParseDateKey = Format$(DateSerial(yyyy, mon, dd), "yyyy-mm-dd")
            Exit Function
        End If
    End If

Fail:
    ParseDateKey = ""
End Function

Public Function TryParseDouble(ByVal v As Variant, ByRef outVal As Double) As Boolean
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

Public Function DayCode(ByVal dt As Date) As String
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
