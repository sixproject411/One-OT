Attribute VB_Name = "modLhpPivotOutput"
Option Explicit

Public Sub ResetAccumulator(ByRef acc() As Double)
    Dim i As Long
    For i = LBound(acc) To UBound(acc)
        acc(i) = 0#
    Next i
End Sub

Public Sub WriteTotalRow(ByRef outArr As Variant, ByVal targetRow As Long, ByVal colDefCount As Long, ByRef acc() As Double, ByVal label As String)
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

Public Sub ApplyDateHeaderFormats(ByVal ws As Worksheet, ByVal colDefs As Collection)
    Dim c As Long
    For c = 1 To colDefs.Count
        Dim def As Variant
        def = colDefs(c)
        If CStr(def(0)) = "date" Then
            ws.Cells(1, 3 + c).NumberFormat = "d/m/yyyy"
        End If
    Next c
End Sub

Public Sub ApplyTotalRowStyles(ByVal ws As Worksheet, ByVal outRows As Long, ByVal outCols As Long)
    Dim rr As Long
    For rr = 4 To outRows
        Dim rowLabel As String
        rowLabel = CStr(ws.Cells(rr, 1).Value2)

        If rowLabel = "TOTAL" Or rowLabel = "TOTAL SEMUA LINE" Then
            With ws.Range(ws.Cells(rr, 1), ws.Cells(rr, outCols))
                .Font.Bold = True
                .Interior.Color = RGB(242, 242, 242)
            End With
        End If

        If rowLabel = "TOTAL SEMUA LINE" Then
            With ws.Range(ws.Cells(rr, 1), ws.Cells(rr, outCols))
                .Interior.Color = RGB(217, 217, 217)
            End With
        End If
    Next rr
End Sub

Public Sub FreezePivotPane(ByVal ws As Worksheet)
    ws.Activate
    ws.Range("D4").Select
    ActiveWindow.FreezePanes = True
End Sub
