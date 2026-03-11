Attribute VB_Name = "modLhpPivotSort"
Option Explicit

Public Function DictKeysToArray(ByVal dict As Object) As String()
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

Public Function CountUniqueLinesFromKeys(ByRef keys() As String) As Long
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

Public Sub QuickSortKeys(ByRef arr() As String, ByVal first As Long, ByVal last As Long)
    Dim i As Long
    Dim j As Long
    Dim pivot As String
    Dim tmp As String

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

Public Sub QuickSortLong(ByRef arr() As Long, ByVal first As Long, ByVal last As Long)
    Dim i As Long
    Dim j As Long
    Dim pivot As Long
    Dim tmp As Long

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

Private Function CompareKey(ByVal a As String, ByVal b As String) As Long
    Dim pa() As String
    Dim pb() As String
    pa = Split(a, "|")
    pb = Split(b, "|")

    Dim la As Long
    Dim lb As Long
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
