Add-Type -AssemblyName System.Windows.Forms
Start-Sleep -Milliseconds 300
[System.Windows.Forms.SendKeys]::SendWait("^+5")
Start-Sleep -Seconds 1
[System.Windows.Forms.SendKeys]::SendWait("cd RxplBackend{ENTER}")
[System.Windows.Forms.SendKeys]::SendWait("npm run dev{ENTER}")
[System.Windows.Forms.SendKeys]::SendWait("+x")
[System.Windows.Forms.SendKeys]::SendWait("^+x")
Set-Location RXPL-Adminui
npm run dev