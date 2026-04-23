param(
  [Parameter(Mandatory = $true)]
  [string]$VpsUser,

  [Parameter(Mandatory = $true)]
  [string]$VpsHost,

  [string]$BindAddress = "127.0.0.1",
  [int]$RemotePort = 2222,
  [int]$LocalPort = 22,
  [string]$IdentityFile = "",
  [string]$TaskName = "ChavessReverseTunnel"
)

$ErrorActionPreference = "Stop"

$scriptPath = Join-Path $PSScriptRoot "start-chavess-reverse-tunnel.ps1"
$argumentList = @(
  "-NoProfile",
  "-ExecutionPolicy", "Bypass",
  "-File", "`"$scriptPath`"",
  "-VpsUser", "`"$VpsUser`"",
  "-VpsHost", "`"$VpsHost`"",
  "-BindAddress", "`"$BindAddress`"",
  "-RemotePort", $RemotePort,
  "-LocalPort", $LocalPort,
  "-KeepAlive"
)

if ($IdentityFile) {
  $argumentList += @("-IdentityFile", "`"$IdentityFile`"")
}

$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument ($argumentList -join " ")
$trigger = New-ScheduledTaskTrigger -AtLogOn
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
