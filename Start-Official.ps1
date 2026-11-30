$ErrorActionPreference = 'Stop'
$taskPreviousKey = $env:CONTEXTBUDGET_API_KEY
try {
    $taskSecret = Read-Host 'DeepSeek official API key (hidden, not saved)' -AsSecureString
    $taskPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($taskSecret)
    try { $env:CONTEXTBUDGET_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($taskPtr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($taskPtr); $taskSecret.Dispose() }
    & node (Join-Path $PSScriptRoot 'scripts/start-official.mjs')
    if ($LASTEXITCODE -ne 0) { throw "Harness exited with code $LASTEXITCODE" }
} finally { $env:CONTEXTBUDGET_API_KEY = $taskPreviousKey }
