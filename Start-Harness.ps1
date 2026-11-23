param([int]$PanelPort = 4319, [int]$HarnessPort = 4320)
$ErrorActionPreference = 'Stop'
if ($PanelPort -lt 1024 -or $PanelPort -gt 65535) { throw 'Invalid panel port' }
$taskHarness = Join-Path (Split-Path $PSScriptRoot -Parent) 'deepseek-harness'
$taskCli = Join-Path $taskHarness 'apps/cli/lib/bin.js'
if (-not (Test-Path -LiteralPath $taskCli)) { throw 'Build the sibling deepseek-harness checkout first.' }
$taskState = Join-Path $PSScriptRoot '.state'
New-Item -ItemType Directory -Force -Path $taskState | Out-Null
$taskPluginUri = ([System.Uri](Join-Path $PSScriptRoot 'src/plugin.mjs')).AbsoluteUri
$taskDataDir = (Join-Path $taskState 'live') -replace '\\', '/'
$taskPatch = Join-Path $taskState 'local.patch.yml'
$taskPatchText = @"
- insert:
    - id: context-budget
      name: '$taskPluginUri'
      config:
        port: $PanelPort
        dataDir: '$($taskDataDir.Replace("'", "''"))'
"@
[System.IO.File]::WriteAllText($taskPatch, $taskPatchText, (New-Object System.Text.UTF8Encoding($false)))
$taskPreviousHome = $env:DSH_HOME
try {
    # Isolated development profile; does not modify the user's normal DSH profile.
    $env:DSH_HOME = Join-Path $taskState 'harness-home'
    Write-Host "ContextBudget panel: http://127.0.0.1:$PanelPort"
    Write-Host "Isolated Harness data: $env:DSH_HOME"
    & node $taskCli web --patch $taskPatch --host 127.0.0.1 --port $HarnessPort --no-open
    if ($LASTEXITCODE -ne 0) { throw "Harness exited with code $LASTEXITCODE" }
} finally { $env:DSH_HOME = $taskPreviousHome }
