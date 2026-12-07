# Wspólne funkcje dla hooków. Zgodne z Windows PowerShell 5.1 i PowerShell 7+.
$ErrorActionPreference = 'Continue'  # 'Stop' w PS 5.1 przerywa skrypt na stderr z git itp.
$utf8 = New-Object System.Text.UTF8Encoding($false)
[Console]::InputEncoding  = $utf8
[Console]::OutputEncoding = $utf8

$ProjectDir = if ($env:CLAUDE_PROJECT_DIR) { $env:CLAUDE_PROJECT_DIR } else { (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path }

function Read-HookInput {
    $raw = [Console]::In.ReadToEnd()
    if ([string]::IsNullOrWhiteSpace($raw)) { return $null }
    try { return $raw | ConvertFrom-Json } catch { return $null }
}

function Get-ProjectConfig {
    $path = Join-Path $ProjectDir '.claude\project.json'
    if (-not (Test-Path $path)) { return $null }
    try { return Get-Content $path -Raw -Encoding UTF8 | ConvertFrom-Json } catch { return $null }
}

# Exit 2 = blokada / informacja zwrotna; treść ze stderr trafia do agenta.
function Exit-Blocked([string]$Message) {
    [Console]::Error.WriteLine($Message)
    exit 2
}

# Uruchamia komendę z project.json przez cmd.exe (działają shimy npm/npx/composer .cmd/.bat).
function Invoke-ProjectCommand([string]$Command) {
    Push-Location $ProjectDir
    try {
        $global:LASTEXITCODE = 0
        $output = & cmd.exe /d /s /c "$Command 2>&1" | Out-String
        return [pscustomobject]@{ Code = $LASTEXITCODE; Output = $output }
    } finally {
        Pop-Location
    }
}

function Get-LastLines([string]$Text, [int]$Count = 40) {
    $lines = $Text -split "`r?`n"
    return ($lines | Select-Object -Last $Count) -join "`n"
}

# Zwraca wpis z project.json -> tools, który obsługuje rozszerzenie pliku (albo $null).
function Get-ToolForFile($Config, [string]$File) {
    $ext = [IO.Path]::GetExtension($File).TrimStart('.').ToLower()
    if (-not $ext) { return $null }
    foreach ($tool in @($Config.tools)) {
        if (-not $tool) { continue }
        $exts = @($tool.extensions) | ForEach-Object { ([string]$_).TrimStart('.').ToLower() }
        if ($exts -contains $ext) { return $tool }
    }
    return $null
}

# Czy ścieżka leży w katalogu, którego nie formatujemy/lintujemy (zależności, buildy).
function Test-IgnoredPath([string]$File) {
    $n = $File -replace '\\', '/'
    return $n -match '/(node_modules|vendor|dist|build|\.next|out|coverage|\.venv|venv|__pycache__)/'
}
