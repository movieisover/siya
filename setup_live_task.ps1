# Siya live dashboard relay - Windows Task Scheduler registration (run once on the home PC)
#
#   powershell -ExecutionPolicy Bypass -File setup_live_task.ps1
#
# - Weekdays 08:35, runs src\live\live_relay.py with pythonw.exe (no console window -> cannot be closed by mistake)
# - The relay itself waits until 08:40 and exits at 15:40 (KST)
# - Runs as the current user while logged on (no password needed). WakeToRun wakes the PC from sleep.
# - Log: logs\live_relay.log   /  Remove: Unregister-ScheduledTask -TaskName "Siya Live Relay" -Confirm:$false

$ErrorActionPreference = "Stop"
$TaskName = "Siya Live Relay"
$Repo     = "C:\projects\stock-analyzer"
$PyW      = "C:\Users\easte\.conda\envs\siya\pythonw.exe"

if (-not (Test-Path $PyW))  { throw "pythonw.exe not found: $PyW" }
if (-not (Test-Path "$Repo\src\live\live_relay.py")) { throw "live_relay.py not found - run 'git pull' in $Repo first" }
New-Item -ItemType Directory -Force -Path "$Repo\logs" | Out-Null

$action   = New-ScheduledTaskAction -Execute $PyW `
              -Argument "src\live\live_relay.py --log-file logs\live_relay.log" `
              -WorkingDirectory $Repo
$trigger  = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Tuesday,Wednesday,Thursday,Friday -At 08:35
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -WakeToRun `
              -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
              -ExecutionTimeLimit (New-TimeSpan -Hours 8) -MultipleInstances IgnoreNew
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings `
  -Principal $principal -Description "Siya live dashboard relay (KIS realtime -> Supabase). 08:40-15:40 KST." -Force | Out-Null

Write-Host "Registered: $TaskName (weekdays 08:35, hidden). Test now:  Start-ScheduledTask -TaskName '$TaskName'"
