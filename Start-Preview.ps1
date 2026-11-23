$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    Write-Host 'ContextBudget preview: http://127.0.0.1:4318'
    & node (Join-Path $PSScriptRoot 'src/serve.mjs')
} finally { Pop-Location }
