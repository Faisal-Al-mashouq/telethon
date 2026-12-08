<#
.SYNOPSIS
  Runs the CaseRelay demo stack for the stage: start | stop | reset | preflight.

.DESCRIPTION
  start      Backend (uvicorn, no reload) + production front end (next build/start) on the given
             ports, keyless unless -Live. Refuses busy ports. Then runs preflight, which resets.
  stop       Kills only the processes this script started (var/demo.pids).
  reset      Resets Sentinel and the relay demo on the running backend and checks both are fresh.
  preflight  Health, one commit for backend and front end, CORS from both origins, a Sentinel dry
             run over the API (plant eSIM, approve, 312 -> 309 + 3, value), every route loads,
             then reset. Prints a table and exits 1 on any red.

  Windows PowerShell 5.1 and PowerShell 7 both work. ASCII only on purpose (5.1 reads it as ANSI).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/demo.ps1 start
  powershell -ExecutionPolicy Bypass -File scripts/demo.ps1 start -Port 3720 -ApiPort 8720
  powershell -ExecutionPolicy Bypass -File scripts/demo.ps1 preflight
  powershell -ExecutionPolicy Bypass -File scripts/demo.ps1 stop
#>
[CmdletBinding()]
param(
  [Parameter(Position = 0)]
  [string]$Command = "",
  # Front end port. Default 3600; reset/preflight/stop use the ports `start` saved unless given.
  [int]$Port = 3600,
  # Backend port. Default 8600.
  [int]$ApiPort = 8600,
  # SAR per avoided contact, Sentinel's value tile. 6.59 is the deck's value (309 -> SAR 2,036).
  [double]$CostPerContact = 6.59,
  # Use the L0/L1 model key from ../.env. Without it the demo is keyless (rules + scripted L1).
  [switch]$Live,
  # Start from a tree with uncommitted changes, or on a reserved port.
  [switch]$Force,
  # Always rebuild the front end, even if the last build matches HEAD and the API URL.
  [switch]$Rebuild,
  # start: print what would run and exit, without starting anything.
  [switch]$DryRun,
  # Where pids, ports and logs go. Default <repo>/var.
  [string]$StateDir = ""
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$Inv = [System.Globalization.CultureInfo]::InvariantCulture

$Repo = Split-Path -Parent $PSScriptRoot
if (-not $StateDir) { $StateDir = Join-Path $Repo "var" }
$PortsFile = Join-Path $StateDir "demo.ports"
$PidsFile = Join-Path $StateDir "demo.pids"
$BuildFile = Join-Path $StateDir "frontend-build.json"
$LogDir = Join-Path $StateDir "logs"
$Node22 = "C:\Users\ajlan\tools\node22"
# Ports other stacks on the team's machines use; never start the stage on them without -Force.
$Reserved = @(3100, 8000)
$Locales = @("en", "ar")
$Routes = @("overview", "console", "incidents", "scorecard", "sentinel", "agents", "nova", "nova/mcp", "chat", "demo")

function Fail([string]$message) {
  Write-Host "demo.ps1: $message" -ForegroundColor Red
  exit 1
}

function Info([string]$message) { Write-Host $message }

# Ports: explicit flags win, then the file `start` wrote, then the defaults.
function Resolve-Ports {
  if ((Test-Path $PortsFile) -and -not $PSBoundParameters_Port -and -not $PSBoundParameters_ApiPort) {
    $saved = Get-Content $PortsFile -Raw | ConvertFrom-Json
    $script:Port = [int]$saved.port
    $script:ApiPort = [int]$saved.apiPort
  }
}

function Test-PortFree([int]$p) {
  $listener = $null
  try {
    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Any, $p)
    $listener.Start()
    return $true
  } catch {
    return $false
  } finally {
    if ($listener) { $listener.Stop() }
  }
}

function Describe-PortOwner([int]$p) {
  try {
    $conn = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction Stop | Select-Object -First 1
    $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $($conn.OwningProcess)"
    return "pid $($conn.OwningProcess): $($proc.CommandLine)"
  } catch {
    return "owner unknown"
  }
}

function Check-Ports {
  if ($Port -eq $ApiPort) { Fail "the front end and backend need different ports (both $Port)." }
  foreach ($p in @($Port, $ApiPort)) {
    if ($p -lt 1 -or $p -gt 65535) { Fail "port $p is not a valid port." }
    if (($Reserved -contains $p) -and -not $Force) {
      Fail "port $p belongs to another stack on this machine; pick other ports or pass -Force."
    }
    if (-not (Test-PortFree $p)) {
      Fail "port $p is busy ($(Describe-PortOwner $p)). Stop it or pick another port; demo.ps1 kills only what it started."
    }
  }
}

function Use-Node {
  if (Test-Path (Join-Path $Node22 "node.exe")) { $env:PATH = "$Node22;$env:PATH" }
  $node = Get-Command node -ErrorAction SilentlyContinue
  if (-not $node) { Fail "node is not on PATH." }
  $version = (& node --version).Trim().TrimStart("v")
  $parts = $version.Split(".") | ForEach-Object { [int]$_ }
  if ($parts[0] -lt 20 -or ($parts[0] -eq 20 -and $parts[1] -lt 19)) {
    Fail "Node $version is too old; Next.js 16 needs 20.19 or newer (put Node 22 in $Node22)."
  }
  if (-not (Get-Command uv -ErrorAction SilentlyContinue)) { Fail "uv is not on PATH." }
  Info "node $version, $((& uv --version).Trim())"
}

function Git-Info {
  $sha = (& git -C $Repo rev-parse HEAD).Trim()
  $branch = (& git -C $Repo rev-parse --abbrev-ref HEAD).Trim()
  $dirty = (& git -C $Repo status --porcelain --untracked-files=no)
  return @{ sha = $sha; branch = $branch; dirty = [bool]$dirty }
}

function ApiUrl { "http://127.0.0.1:$ApiPort" }
function WebUrl { "http://127.0.0.1:$Port" }
function Origins { "http://localhost:$Port,http://127.0.0.1:$Port" }

function Api([string]$method, [string]$path, $body = $null) {
  $req = @{ Method = $method; Uri = "$(ApiUrl)$path"; UseBasicParsing = $true; TimeoutSec = 15 }
  if ($null -ne $body) {
    $req.ContentType = "application/json"
    $req.Body = ($body | ConvertTo-Json -Compress -Depth 5)
  }
  return Invoke-RestMethod @req
}

function Wait-Until([scriptblock]$check, [int]$seconds, [string]$what) {
  $deadline = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $deadline) {
    try { if (& $check) { return $true } } catch { }
    Start-Sleep -Milliseconds 500
  }
  return $false
}

# --- stop ------------------------------------------------------------------------------------

function Stop-Demo {
  if (-not (Test-Path $PidsFile)) { Info "Nothing to stop: no $PidsFile."; return }
  foreach ($line in Get-Content $PidsFile) {
    $id = $line.Trim()
    if (-not $id) { continue }
    if (Get-Process -Id $id -ErrorAction SilentlyContinue) {
      & cmd /c "taskkill /T /F /PID $id >nul 2>&1"
      Info "stopped pid $id"
    }
  }
  Remove-Item $PidsFile -Force
}

# --- reset -----------------------------------------------------------------------------------

# Throws when the backend is down or a reset did not take.
function Reset-Demo {
  try {
    Api POST "/api/sentinel/demo/reset" | Out-Null
    Api POST "/api/commands" @{ type = "reset" } | Out-Null
  } catch {
    throw "the backend at $(ApiUrl) is not reachable ($($_.Exception.Message))."
  }
  $sentinel = Api GET "/api/sentinel/incidents"
  if (@($sentinel.items).Count -ne 0) { throw "Sentinel still has incidents after the reset." }
  return "reset: Sentinel all clear, relay demo back to its seed."
}

# --- preflight -------------------------------------------------------------------------------

$Results = New-Object System.Collections.ArrayList
function Record([string]$name, [bool]$ok, [string]$detail) {
  [void]$Results.Add([pscustomobject]@{ Check = $name; Result = $(if ($ok) { "green" } else { "RED" }); Detail = $detail })
}

function Run-Check([string]$name, [scriptblock]$block) {
  try {
    $detail = & $block
    Record $name $true "$detail"
  } catch {
    Record $name $false $_.Exception.Message
  }
}

function Preflight {
  $git = Git-Info
  $expectedValue = [math]::Round(309 * $CostPerContact)

  Run-Check "backend health" {
    $h = Api GET "/api/health"
    if ($h.status -ne "ok") { throw "status $($h.status)" }
    if ($h.model -and -not $Live) { throw "a model is configured ($($h.model)); the stage runs keyless" }
    "ok, model $(if ($h.model) { $h.model } else { 'none (keyless)' })"
  }
  Run-Check "same commit" {
    $h = Api GET "/api/health"
    $html = (Invoke-WebRequest -Uri "$(WebUrl)/en/overview" -UseBasicParsing -TimeoutSec 30).Content
    $m = [regex]::Match($html, '<meta name="caserelay-build" content="([^"]+)"')
    $web = if ($m.Success) { $m.Groups[1].Value } else { "missing" }
    if ($h.commit -ne $git.sha) { throw "backend $($h.commit) vs HEAD $($git.sha)" }
    if ($web -ne $git.sha) { throw "front end $web vs HEAD $($git.sha) (rebuild with -Rebuild)" }
    "$($git.sha.Substring(0, 8)) on $($git.branch)"
  }
  foreach ($origin in (Origins).Split(",")) {
    Run-Check "CORS $origin" {
      $r = Invoke-WebRequest -Method Options -Uri "$(ApiUrl)/api/commands" -UseBasicParsing -TimeoutSec 15 -Headers @{
        Origin = $origin; "Access-Control-Request-Method" = "POST"; "Access-Control-Request-Headers" = "content-type"
      }
      $allowed = $r.Headers["Access-Control-Allow-Origin"]
      if ($r.StatusCode -ne 200 -or $allowed -ne $origin) { throw "status $($r.StatusCode), allow-origin '$allowed'" }
      "allowed"
    }
  }
  Run-Check "Sentinel dry run" {
    Api POST "/api/sentinel/demo/reset" | Out-Null
    Api POST "/api/sentinel/demo/inject" @{ defect = "esim" } | Out-Null
    $script:incident = $null
    $found = Wait-Until {
      $script:incident = @((Api GET "/api/sentinel/incidents").items) |
        Where-Object { $_.ownerAggregatorId -eq "nova" } | Select-Object -First 1
      $null -ne $script:incident -and $script:incident.blastRadius -eq 312
    } 20 "the eSIM incident"
    if (-not $found) { throw "no Nova incident with 312 affected within 20 s" }
    Api POST "/api/sentinel/incidents/$($script:incident.id)/playbook" @{ approvedBy = "layla" } | Out-Null
    $script:fixed = $null
    $done = Wait-Until {
      $script:fixed = Api GET "/api/sentinel/incidents/$($script:incident.id)"
      $script:fixed.remediation.verified + $script:fixed.remediation.escalated -ge 312
    } 60 "the fix"
    if (-not $done) { throw "the fix did not finish within 60 s" }
    $r = $script:fixed.remediation
    if ($r.verified -ne 309 -or $r.escalated -ne 3) { throw "$($r.verified) verified + $($r.escalated) to a person, expected 309 + 3" }
    $value = [math]::Round((Api GET "/api/sentinel/metrics").metrics.preventedValueSar)
    if ($value -ne $expectedValue) { throw "value SAR $value, expected SAR $expectedValue" }
    Api POST "/api/sentinel/demo/reset" | Out-Null
    "nova 312 -> 309 + 3, SAR $($value.ToString('N0', $Inv)); reset"
  }
  foreach ($lang in $Locales) {
    foreach ($route in $Routes) {
      $path = "/$lang/$route"
      Run-Check "route $path" {
        $r = Invoke-WebRequest -Uri "$(WebUrl)$path" -UseBasicParsing -TimeoutSec 30
        if ($r.StatusCode -ne 200) { throw "status $($r.StatusCode)" }
        "200"
      }
    }
  }
  Run-Check "reset all" { Reset-Demo }

  $Results | Format-Table -AutoSize | Out-String -Width 200 | Write-Host
  $red = @($Results | Where-Object { $_.Result -eq "RED" }).Count
  if ($red -gt 0) { Fail "preflight: $red red." }
  Info "preflight: all green. Stage: http://localhost:$Port/en/demo"
}

# --- start -----------------------------------------------------------------------------------

function Start-Demo {
  if ($CostPerContact -le 0) { Fail "-CostPerContact must be greater than 0." }
  Check-Ports
  $git = Git-Info
  if ($git.dirty -and -not $Force -and -not $DryRun) {
    Fail "the tree has uncommitted changes, so the build would not match $($git.sha.Substring(0, 8)). Commit, or pass -Force."
  }
  $cost = $CostPerContact.ToString($Inv)
  $backendEnv = [ordered]@{
    FRONTEND_ORIGIN = (Origins)
    STREAM_MAX_SECONDS = "1800"
    SENTINEL_COST_PER_CONTACT_SAR = $cost
    CASERELAY_COMMIT = $git.sha
    CASERELAY_BRANCH = $git.branch
  }
  $uvArgs = @("run", "--frozen")
  if ($Live -and (Test-Path (Join-Path $Repo ".env"))) { $uvArgs += @("--env-file", "../.env") }
  $uvArgs += @("uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "$ApiPort", "--timeout-graceful-shutdown", "1")
  $frontendEnv = [ordered]@{ NEXT_PUBLIC_CASERELAY_API_URL = (ApiUrl); NEXT_PUBLIC_BUILD_SHA = $git.sha }

  Info "CaseRelay demo: $($git.branch) @ $($git.sha.Substring(0, 8))"
  Info "backend  $(ApiUrl)  (uv $($uvArgs -join ' '))"
  foreach ($k in $backendEnv.Keys) { Info "  $k=$($backendEnv[$k])" }
  Info "  L0_API_KEY=$(if ($Live) { '(from .env)' } else { '(empty: keyless)' })"
  Info "frontend $(WebUrl)  (next build + next start)"
  foreach ($k in $frontendEnv.Keys) { Info "  $k=$($frontendEnv[$k])" }
  if ($DryRun) { Info "dry run: nothing started."; return }

  Use-Node
  New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
  if (Test-Path $PidsFile) { Fail "$PidsFile exists: run 'demo.ps1 stop' first." }

  # Children inherit this process's environment: set it, start, then restore.
  $saved = @{}
  foreach ($k in @($backendEnv.Keys) + @("L0_API_KEY")) { $saved[$k] = [Environment]::GetEnvironmentVariable($k) }
  foreach ($k in $backendEnv.Keys) { [Environment]::SetEnvironmentVariable($k, $backendEnv[$k]) }
  if (-not $Live) { [Environment]::SetEnvironmentVariable("L0_API_KEY", $null) }
  try {
    $backend = Start-Process -FilePath "uv" -ArgumentList $uvArgs -WorkingDirectory (Join-Path $Repo "backend") `
      -RedirectStandardOutput (Join-Path $LogDir "backend.out.log") -RedirectStandardError (Join-Path $LogDir "backend.log") `
      -WindowStyle Hidden -PassThru
  } finally {
    foreach ($k in $saved.Keys) { [Environment]::SetEnvironmentVariable($k, $saved[$k]) }
  }
  Set-Content -Path $PidsFile -Value $backend.Id
  @{ port = $Port; apiPort = $ApiPort } | ConvertTo-Json | Set-Content -Path $PortsFile

  $frontend = Join-Path $Repo "frontend"
  $next = Join-Path $frontend "node_modules\next\dist\bin\next"
  if (-not (Test-Path $next)) { Stop-Demo; Fail "frontend/node_modules is missing: run 'npm ci' in frontend." }
  $want = @{ sha = $git.sha; apiUrl = (ApiUrl) } | ConvertTo-Json -Compress
  $have = if (Test-Path $BuildFile) { (Get-Content $BuildFile -Raw).Trim() } else { "" }
  $built = Test-Path (Join-Path $frontend ".next\BUILD_ID")
  foreach ($k in $frontendEnv.Keys) { [Environment]::SetEnvironmentVariable($k, $frontendEnv[$k]) }
  try {
    if ($Rebuild -or -not $built -or $have -ne $want) {
      Info "building the front end (about a minute)..."
      $build = Start-Process -FilePath "node" -ArgumentList @($next, "build") -WorkingDirectory $frontend `
        -RedirectStandardOutput (Join-Path $LogDir "frontend-build.log") -RedirectStandardError (Join-Path $LogDir "frontend-build.err.log") `
        -NoNewWindow -Wait -PassThru
      if ($build.ExitCode -ne 0) { Stop-Demo; Fail "next build failed: see $LogDir\frontend-build.log" }
      Set-Content -Path $BuildFile -Value $want
    } else {
      Info "front end already built for this commit and API."
    }
    $web = Start-Process -FilePath "node" -ArgumentList @($next, "start", "-p", "$Port") -WorkingDirectory $frontend `
      -RedirectStandardOutput (Join-Path $LogDir "frontend.log") -RedirectStandardError (Join-Path $LogDir "frontend.err.log") `
      -WindowStyle Hidden -PassThru
  } finally {
    foreach ($k in $frontendEnv.Keys) { [Environment]::SetEnvironmentVariable($k, $null) }
  }
  Add-Content -Path $PidsFile -Value $web.Id

  $up = Wait-Until { (Api GET "/api/health").status -eq "ok" } 60 "backend"
  if (-not $up) { Fail "the backend did not answer in 60 s: see $LogDir\backend.log ('demo.ps1 stop' to clean up)." }
  $webUp = Wait-Until { (Invoke-WebRequest -Uri "$(WebUrl)/en/overview" -UseBasicParsing -TimeoutSec 10).StatusCode -eq 200 } 60 "frontend"
  if (-not $webUp) { Fail "the front end did not answer in 60 s: see $LogDir\frontend.log ('demo.ps1 stop' to clean up)." }
  Info "started: backend pid $($backend.Id), front end pid $($web.Id). Logs in $LogDir."
  Preflight
}

# --- main ------------------------------------------------------------------------------------

$PSBoundParameters_Port = $PSBoundParameters.ContainsKey("Port")
$PSBoundParameters_ApiPort = $PSBoundParameters.ContainsKey("ApiPort")

switch ($Command.ToLowerInvariant()) {
  "start" { Start-Demo }
  "stop" { Stop-Demo }
  "reset" {
    Resolve-Ports
    try { Info (Reset-Demo) } catch { Fail $_.Exception.Message }
  }
  "preflight" { Resolve-Ports; Preflight }
  default { Fail "usage: demo.ps1 <start|stop|reset|preflight> [-Port 3600] [-ApiPort 8600] [-CostPerContact 6.59] [-Live] [-Force] [-Rebuild] [-DryRun]" }
}
