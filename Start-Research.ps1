param([switch]$WithoutModel)
$ErrorActionPreference = 'Stop'
$taskDir = Join-Path $PSScriptRoot '.state/research'
New-Item -ItemType Directory -Force -Path $taskDir | Out-Null
$taskConfig = Join-Path $taskDir 'model.json'
if (-not (Test-Path -LiteralPath $taskConfig)) {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'config/research.example.json') -Destination $taskConfig
}
$taskModel = Get-Content -LiteralPath $taskConfig -Raw | ConvertFrom-Json
$taskPreviousKey = $env:CONTEXTBUDGET_API_KEY
try {
    Remove-Item Env:CONTEXTBUDGET_API_KEY -ErrorAction SilentlyContinue
    if (-not $WithoutModel -and $taskModel.baseURL -and $taskModel.model) {
        $taskSecret = Read-Host 'Research API key (hidden, this process only)' -AsSecureString
        $taskPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($taskSecret)
        try { $env:CONTEXTBUDGET_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($taskPtr) }
        finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($taskPtr); $taskSecret.Dispose() }
    } else { Write-Host "No model key loaded. Configure $taskConfig to enable research requests." }
    & node (Join-Path $PSScriptRoot 'scripts/start-research.mjs')
    if ($LASTEXITCODE -ne 0) { throw "Research Harness exited with code $LASTEXITCODE" }
} finally { $env:CONTEXTBUDGET_API_KEY = $taskPreviousKey }
