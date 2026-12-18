$ErrorActionPreference = 'Continue'
$dir = 'C:\Users\bisma\.gemini\antigravity\brain\429b312c-ce10-4ee8-8d36-0316da00af24\scratch\cenzstudio'
$profile = Join-Path $dir 'edge-cdp-profile-2'
if (Test-Path $profile) { Remove-Item -Recurse -Force $profile }

$p = Start-Process -FilePath 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe' `
  -ArgumentList '--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-port=9333','--remote-debugging-address=127.0.0.1',"--user-data-dir=$profile",'https://beta.cenzstudio.com/' `
  -PassThru -WindowStyle Hidden

try {
  Start-Sleep -Seconds 6
  $targetsRaw = rea list-browser-targets http://127.0.0.1:9333 --json
  $targetsRaw | Out-File -Encoding utf8 (Join-Path $dir 'cdp-targets.json')
  $targets = $targetsRaw | ConvertFrom-Json
  $tid = $targets.normalized_result.targets[0].target_id
  Write-Output "TARGET_ID=$tid URL=$($targets.normalized_result.targets[0].url)"
  if (-not $tid) { throw "No target found" }

  Write-Output "=== Running inspect-web-page ==="
  $inspectOut = Join-Path $dir 'evidence-cdp-inspect.json'
  if (Test-Path $inspectOut) { Remove-Item -Force $inspectOut }
  rea inspect-web-page http://127.0.0.1:9333 $tid --observation-ms 2000 --command-timeout-ms 45000 --include-script-sources --include-accessibility-text --include-console-text --include-json-body-shapes --include-websocket-shapes --include-storage-keys --detail summary --evidence_output $inspectOut --json | Out-File -Encoding utf8 (Join-Path $dir 'summary-cdp-inspect.json')
  Write-Output "inspect-web-page exit=$LASTEXITCODE exists=$(Test-Path $inspectOut)"

  Write-Output "=== Running analyze-web-bundle ==="
  $bundleOut = Join-Path $dir 'evidence-cdp-bundle.json'
  if (Test-Path $bundleOut) { Remove-Item -Force $bundleOut }
  rea analyze-web-bundle http://127.0.0.1:9333 $tid --observation-ms 1000 --command-timeout-ms 45000 --fetch-source-maps --detail summary --evidence_output $bundleOut --json | Out-File -Encoding utf8 (Join-Path $dir 'summary-cdp-bundle.json')
  Write-Output "analyze-web-bundle exit=$LASTEXITCODE exists=$(Test-Path $bundleOut)"

  Write-Output "=== Running discover-webmcp-tools ==="
  rea discover-webmcp-tools http://127.0.0.1:9333 $tid --json | Out-File -Encoding utf8 (Join-Path $dir 'cdp-webmcp.json')
  Write-Output "discover-webmcp-tools exit=$LASTEXITCODE"
} finally {
  if ($p -and -not $p.HasExited) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
  Get-Process msedge -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like '*edge-cdp-profile-2*' } | Stop-Process -Force -ErrorAction SilentlyContinue
  Write-Output "Cleaned up Edge PID=$($p.Id)"
}
