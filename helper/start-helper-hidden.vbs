' Starts the Pit Wall helper in the background, with no window.
' Used by "Launch LMU with Pit Wall.bat" (Steam launch options).
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
cmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & dir & "\lmu-fuel-helper.ps1"" -WithGame"
CreateObject("WScript.Shell").Run cmd, 0, False
