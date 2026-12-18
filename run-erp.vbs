Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

' مسار المجلد الحالي
appDir = fso.GetParentFolderName(WScript.ScriptFullName)
WshShell.CurrentDirectory = appDir

targetUrl = "http://localhost:5050"
healthUrl = "http://localhost:5050/api/health"

Function IsServerRunning()
    On Error Resume Next
    Dim http
    Set http = CreateObject("MSXML2.ServerXMLHTTP.6.0")
    If http Is Nothing Then
        Set http = CreateObject("MSXML2.ServerXMLHTTP")
    End If
    http.setTimeouts 500, 500, 500, 500
    http.open "GET", healthUrl, False
    http.send
    If Err.Number = 0 And http.status = 200 Then
        IsServerRunning = True
    Else
        IsServerRunning = False
    End If
    Set http = Nothing
    On Error GoTo 0
End Function

electronExe = appDir & "\node_modules\electron\dist\electron.exe"

' إذا لم يكن السيرفر يعمل وكان Electron متوفراً، شغّل تطبيق سطح المكتب مباشرة
If Not IsServerRunning() And fso.FileExists(electronExe) Then
    On Error Resume Next
    WshShell.Environment("PROCESS").Remove("ELECTRON_RUN_AS_NODE")
    On Error GoTo 0
    WshShell.Run """" & electronExe & """ """ & appDir & """", 1, False
    WScript.Quit 0
End If

' إذا لم يكن السيرفر يعمل (وضع الويب الاحتياطي)، قم بتشغيله في الخلفية وانتظر حتى يصبح جاهزاً تماماً
If Not IsServerRunning() Then
    serverScript = appDir & "\server\src\index.js"
    logFile = appDir & "\server.log"
    
    ' تشغيل خادم Node.js مع توجيه السجلات لملف server.log لتفادي الإغلاق الصامت
    WshShell.Run "cmd.exe /c node """ & serverScript & """ > """ & logFile & """ 2>&1", 0, False
    
    ' فحص دوري كل 300 ميلي ثانية حتى يتأكد أن المنفذ 5050 يعمل ويستجيب (بحد أقصى 15 ثانية)
    For i = 1 To 50
        WScript.Sleep 300
        If IsServerRunning() Then Exit For
    Next
End If

' مسارات المتصفحات المحتملة (Chrome ثم Edge)
browserPaths = Array( _
    "C:\Program Files\Google\Chrome\Application\chrome.exe", _
    "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe", _
    "C:\Users\" & WshShell.ExpandEnvironmentStrings("%USERNAME%") & "\AppData\Local\Google\Chrome\Application\chrome.exe", _
    "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", _
    "C:\Program Files\Microsoft\Edge\Application\msedge.exe" _
)

browserExe = ""
For Each p In browserPaths
    If fso.FileExists(p) Then
        browserExe = p
        Exit For
    End If
Next

If browserExe <> "" Then
    ' تشغيل المتصفح في وضع التطبيق المستقل (App Window بدون أشرطة)
    WshShell.Run """" & browserExe & """ --app=" & targetUrl & " --window-size=1366,850 --start-maximized", 1, False
Else
    ' فتح المتصفح الافتراضي في حال عدم وجود Chrome/Edge
    WshShell.Run targetUrl, 1, False
End If
