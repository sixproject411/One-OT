Attribute VB_Name = "modLhpPivotColumns"
Option Explicit

Public Function BuildColDefs(ByVal periods As Collection, ByVal showP As Boolean, ByVal showYtd As Boolean) As Collection
    ' Each colDef: Array(kind, label, periodIndex, startDay, day)
    ' kind: date/period/ytd/grand
    Dim defs As New Collection

    Dim p As Long
    For p = 1 To periods.Count
        Dim pe As Variant
        pe = periods(p)

        Dim sd As Long
        Dim ed As Long
        sd = CLng(pe(0))
        ed = CLng(pe(1))

        Dim d As Long
        For d = sd To ed
            defs.Add Array("date", "", p, sd, d)
        Next d

        If showP Then defs.Add Array("period", "P" & CStr(p), p, sd, 0)
        If showYtd Then defs.Add Array("ytd", "YTD P" & CStr(p), p, sd, 0)
    Next p

    defs.Add Array("grand", "GRAND", 0, 0, 0)

    Set BuildColDefs = defs
End Function
