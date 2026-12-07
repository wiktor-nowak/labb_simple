# PreToolUse (Bash|PowerShell): blokuje niebezpieczne komendy, w składni bash, cmd i PowerShell.
. "$PSScriptRoot\_common.ps1"

$hook = Read-HookInput
$command = [string]$hook.tool_input.command
if ([string]::IsNullOrWhiteSpace($command)) { exit 0 }

# Cel "wszystko": katalog główny, dysk, katalog domowy, gwiazdka, bieżący katalog.
$danger = '(\s|^)["'']?([a-z]:[\\/]?|[\\/]|~[\\/]?|\$home|\$env:userprofile|%userprofile%|\*|\.)["'']?(\s|$|;)'

$rules = [ordered]@{
    'usuwanie rekurencyjne całego dysku/katalogu domowego/bieżącego' = "(\brm\b|\bremove-item\b|\bri\b|\bdel\b|\berase\b|\brd\b|\brmdir\b)[^|;&]*$danger"
    'git push --force (użyj --force-with-lease albo poproś użytkownika)' = 'git\s+push\b.*(--force(?!-with-lease)|\s-f\b)'
    'git reset --hard'                         = 'git\s+reset\s+--hard'
    'git clean -f'                             = 'git\s+clean\s+-[a-z]*f'
    'pobranie i wykonanie skryptu z sieci'     = '(curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)\b.*\|\s*(sudo\s+)?(iex|invoke-expression|sh|bash|pwsh|powershell)\b'
    'formatowanie dysku'                       = '(\bformat-volume\b|\bformat\s+[a-z]:|\bclear-disk\b)'
    'zmiana polityki wykonywania skryptów'     = 'set-executionpolicy\s+(unrestricted|bypass)'
    'edycja rejestru systemowego'              = '(\breg\s+(delete|add)\b|remove-item(property)?\s+.*hklm:)'
    'wyłączenie/restart komputera'             = '\b(shutdown|stop-computer|restart-computer)\b'
    'DROP TABLE/DATABASE'                      = 'drop\s+(table|database)\b'
    'chmod -R 777'                             = 'chmod\s+-r\s+777'
}

# WordPress (WP-CLI) i publikacja paczek - nieodwracalne operacje na danych/rejestrze.
$rules['wp db reset/drop/clean/import (nadpisuje bazę)'] = '\bwp\s+db\s+(reset|drop|clean|import)\b'
$rules['wp site empty']                                  = '\bwp\s+site\s+empty\b'
$rules['wp search-replace bez --dry-run']                = '\bwp\s+search-replace\b(?!.*--dry-run)'
$rules['publikacja paczki (npm publish)']                = '\b(npm|pnpm|yarn)\s+publish\b'

foreach ($name in $rules.Keys) {
    if ($command -match $rules[$name]) {
        Exit-Blocked "Zablokowane przez guard-commands.ps1: $name. Jeśli to naprawdę potrzebne, poproś użytkownika, żeby wykonał to sam."
    }
}
exit 0
