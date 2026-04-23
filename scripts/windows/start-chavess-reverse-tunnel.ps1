param(
  [Parameter(Mandatory = $true)]
  [string]$VpsUser,

  [Parameter(Mandatory = $true)]
  [string]$VpsHost,

  [string]$BindAddress = "127.0.0.1",
  [int]$RemotePort = 2222,
  [int]$LocalPort = 22,
  [string]$IdentityFile = "",
  [switch]$KeepAlive
)

$ErrorActionPreference = "Stop"

$sshArgs = @(
  "-NT",
  "-o", "ServerAliveInterval=30",
  "-o", "ServerAliveCountMax=3",
  "-o", "BatchMode=yes",
  "-o", "StrictHostKeyChecking=yes",
  "-o", "ExitOnForwardFailure=yes",
  "-o", "GatewayPorts=no",
  "-R", "$BindAddress`:$RemotePort`:localhost`:$LocalPort"
)

if ($IdentityFile) {
  $sshArgs += @("-i", $IdentityFile)
}

$sshArgs += "$VpsUser@$VpsHost"

do {
  & ssh @sshArgs
  if (-not $KeepAlive) {
    break
  }
  Start-Sleep -Seconds 5
} while ($true)
