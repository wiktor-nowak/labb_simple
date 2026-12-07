# PreToolUse (Edit|Write|MultiEdit): chroni pliki, których agent nie powinien ruszać.
. "$PSScriptRoot\_common.ps1"

$hook = Read-HookInput
$file = [string]$hook.tool_input.file_path
if ([string]::IsNullOrWhiteSpace($file)) { exit 0 }
$normalized = $file -replace '\\', '/'

$protected = [ordered]@{
    'sekrety (.env)'                    = '(^|/)\.env($|\.(?!(example|sample|template)$))'
    'katalog .git'                      = '(^|/)\.git/'
    'lockfile (zmienia go menedżer pakietów)' = '(^|/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|composer\.lock|poetry\.lock|uv\.lock|Cargo\.lock|packages\.lock\.json)$'
    'hooki (agent nie wyłącza strażników)'    = '(^|/)\.claude/hooks/'
    'ustawienia hooków'                 = '(^|/)\.claude/settings\.json$'
}

foreach ($name in $protected.Keys) {
    if ($normalized -match $protected[$name]) {
        Exit-Blocked "Plik chroniony: $name ($file). Zmień go właściwym narzędziem albo poproś użytkownika."
    }
}

# Dodatkowe ścieżki z project.json -> protectedPaths (wzorce regex na ścieżce z ukośnikami '/'),
# np. rdzeń WordPressa, motyw nadrzędny, cudze wtyczki.
$config = Get-ProjectConfig
foreach ($pattern in @($config.protectedPaths)) {
    if ($pattern -and $normalized -match [string]$pattern) {
        Exit-Blocked "Ścieżka chroniona w tym projekcie (project.json -> protectedPaths: $pattern): $file. Zapytaj użytkownika, zanim cokolwiek tu zmienisz."
    }
}
exit 0
