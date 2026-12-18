$ErrorActionPreference = 'Continue'
$dir = 'C:\Users\bisma\.gemini\antigravity\brain\429b312c-ce10-4ee8-8d36-0316da00af24\scratch\cenzstudio'
$tid = '0BBF1993866B1055A0AF46D6B32F26D4'
$routes = @('library', 'album', 'backup', 'account')

foreach ($r in $routes) {
  Write-Output "=== Navigating to /en/dashboard/$r ==="
  $scen = @{
    browser = @{ mode = 'connect'; cdp_endpoint = 'http://127.0.0.1:9222'; target_id = $tid }
    start_url = @{ url = "https://beta.cenzstudio.com/en/dashboard/$r" }
    actions = @(
      @{ step_id = 'wait'; action = 'wait_for_timeout'; duration_ms = 2500 }
    )
    capture = @{
      at_end = @('url')
      events = @()
      network = @{ request_body = $false; response_body = $false; header_values = $false }
    }
  } | ConvertTo-Json -Depth 6
  $scenPath = Join-Path $dir "scen-$r.json"
  $scen | Out-File -Encoding utf8 $scenPath
  rea capture-browser-scenario $scenPath --no-retain --json | Out-Null
  Write-Output "  nav exit=$LASTEXITCODE"

  $inspOut = Join-Path $dir "ev-auth-$r.json"
  if (Test-Path $inspOut) { Remove-Item -Force $inspOut }
  rea inspect-web-page http://127.0.0.1:9222 $tid --allowed-origins https://beta.cenzstudio.com --observation-ms 1000 --command-timeout-ms 45000 --include-script-sources --include-storage-keys --detail summary --evidence_output $inspOut --json | Out-File -Encoding utf8 (Join-Path $dir "sum-auth-$r.json")
  Write-Output "  inspect exit=$LASTEXITCODE exists=$(Test-Path $inspOut)"
}

# Navigate back to /en/dashboard cleanly
$back = @{
  browser = @{ mode = 'connect'; cdp_endpoint = 'http://127.0.0.1:9222'; target_id = $tid }
  start_url = @{ url = 'https://beta.cenzstudio.com/en/dashboard' }
  actions = @()
  capture = @{ at_end = @('url'); events = @() }
} | ConvertTo-Json -Depth 6
$backPath = Join-Path $dir 'scen-back.json'
$back | Out-File -Encoding utf8 $backPath
rea capture-browser-scenario $backPath --no-retain --json | Out-Null
Write-Output "Returned to /en/dashboard"
