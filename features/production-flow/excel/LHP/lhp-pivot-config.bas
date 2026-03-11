Attribute VB_Name = "modLhpPivotConfig"
Option Explicit

Public Const CFG_SHEET_NAME As String = "Config"
Public Const OUT_SHEET_NAME As String = "Pivot LHP"
Public Const SRC_SHEET_NAME As String = "Input FG"

Public Const CFG_SOURCE_PATH_CELL As String = "B1"
Public Const CFG_MONTH_KEY_CELL As String = "B2"
Public Const CFG_WEEK_MODE_CELL As String = "B3"
Public Const CFG_CUSTOM_END_DAYS_CELL As String = "B4"
Public Const CFG_SHOW_P_CELL As String = "B5"
Public Const CFG_SHOW_YTD_CELL As String = "B6"

Public Function GetSourcePath(ByVal wsCfg As Worksheet) As String
    GetSourcePath = Trim$(CStr(wsCfg.Range(CFG_SOURCE_PATH_CELL).Value2))
End Function

Public Function GetMonthKey(ByVal wsCfg As Worksheet) As String
    GetMonthKey = Trim$(CStr(wsCfg.Range(CFG_MONTH_KEY_CELL).Value2))
End Function

Public Function GetWeekMode(ByVal wsCfg As Worksheet) As String
    Dim modeValue As String
    modeValue = LCase$(Trim$(CStr(wsCfg.Range(CFG_WEEK_MODE_CELL).Value2)))
    If modeValue <> "custom" Then modeValue = "auto"
    GetWeekMode = modeValue
End Function

Public Function GetCustomEndDaysText(ByVal wsCfg As Worksheet) As String
    GetCustomEndDaysText = Trim$(CStr(wsCfg.Range(CFG_CUSTOM_END_DAYS_CELL).Value2))
End Function

Public Function GetShowP(ByVal wsCfg As Worksheet) As Boolean
    GetShowP = ParseBooleanCell(wsCfg.Range(CFG_SHOW_P_CELL).Value2)
End Function

Public Function GetShowYtd(ByVal wsCfg As Worksheet) As Boolean
    GetShowYtd = ParseBooleanCell(wsCfg.Range(CFG_SHOW_YTD_CELL).Value2)
End Function

Public Function ValidateSourceHeaders(ByVal wsSrc As Worksheet) As Boolean
    ValidateSourceHeaders = False

    If UCase$(Trim$(CStr(wsSrc.Range("A1").Value2))) <> "TGL" Then Exit Function
    If UCase$(Trim$(CStr(wsSrc.Range("B1").Value2))) <> "LINE" Then Exit Function
    If UCase$(Trim$(CStr(wsSrc.Range("D1").Value2))) <> "ITEM NO" Then Exit Function
    If UCase$(Trim$(CStr(wsSrc.Range("E1").Value2))) <> "DESCRIPTION" Then Exit Function
    If UCase$(Trim$(CStr(wsSrc.Range("G1").Value2))) <> "ACTUAL QTY" Then Exit Function

    ValidateSourceHeaders = True
End Function

Public Function PickDominantMonth(ByVal monthCounts As Object) As String
    Dim bestKey As String
    bestKey = ""

    Dim bestCount As Long
    bestCount = -1

    Dim k As Variant
    For Each k In monthCounts.Keys
        If CLng(monthCounts(k)) > bestCount Then
            bestCount = CLng(monthCounts(k))
            bestKey = CStr(k)
        End If
    Next k

    PickDominantMonth = bestKey
End Function

Public Function IsMonthKey(ByVal monthKey As String) As Boolean
    IsMonthKey = False

    If Len(monthKey) <> 7 Then Exit Function
    If Mid$(monthKey, 5, 1) <> "-" Then Exit Function
    If Not IsNumeric(Left$(monthKey, 4)) Then Exit Function
    If Not IsNumeric(Mid$(monthKey, 6, 2)) Then Exit Function

    Dim yearValue As Long
    Dim monthValue As Long
    yearValue = CLng(Left$(monthKey, 4))
    monthValue = CLng(Mid$(monthKey, 6, 2))

    If yearValue < 2000 Or yearValue > 2100 Then Exit Function
    If monthValue < 1 Or monthValue > 12 Then Exit Function

    IsMonthKey = True
End Function

Private Function ParseBooleanCell(ByVal v As Variant) As Boolean
    If VarType(v) = vbBoolean Then
        ParseBooleanCell = CBool(v)
        Exit Function
    End If

    If IsNumeric(v) Then
        ParseBooleanCell = (CDbl(v) <> 0)
        Exit Function
    End If

    Dim s As String
    s = UCase$(Trim$(CStr(v)))

    ParseBooleanCell = (s = "TRUE" Or s = "1" Or s = "ON" Or s = "YA" Or s = "YES")
End Function
