# Stop: zanim agent skończy pracę, testy muszą przechodzić.
# project.json -> test.mode:
#   "changed" - tylko testy związane ze zmienionymi plikami (test.changed), domyślne dla istniejących projektów
#   "all"     - cały zestaw (test.all)
#   "off"     - wyłączony
# Exit 2 = agent dostaje wynik testów i pracuje dalej. Blokuje tylko raz na turę (stop_hook_active).
. "$PSScriptRoot\_common.ps1"

$hook = Read-HookInput
if ($hook -and $hook.stop_hook_active -eq $true) { exit 0 }

$config = Get-ProjectConfig
if (-not $config -or -not $config.test) { exit 0 }
$test = $config.test
$mode = if ($test.mode) { ([string]$test.mode).ToLower() } else { 'all' }
if ($mode -eq 'off') { exit 0 }

# Pomiń, jeśli nic nie zmieniono w repozytorium (np. sama rozmowa).
if (Get-Command git -ErrorAction SilentlyContinue) {
    Push-Location $ProjectDir
    $inRepo = (& git rev-parse --is-inside-work-tree 2>$null) -eq 'true'
    $dirty = if ($inRepo) { & git status --porcelain 2>$null } else { $null }
    Pop-Location
    if ($inRepo -and -not $dirty) { exit 0 }
}

$command = if ($mode -eq 'changed' -and $test.changed) { [string]$test.changed } else { [string]$test.all }
if ([string]::IsNullOrWhiteSpace($command)) { exit 0 }

$result = Invoke-ProjectCommand $command
if ($result.Code -ne 0) {
    $known = Join-Path $ProjectDir '.claude\known-failures.md'
    $hint = if (Test-Path $known) { 'Testy z listy .claude/known-failures.md nie przechodziły już wcześniej - nie naprawiaj ich teraz, chyba że to Twoje zadanie; wymień je w podsumowaniu.' } else { '' }
    Exit-Blocked (@(
        "Testy nie przechodzą (tryb: $mode) - nie kończ jeszcze pracy."
        'Jeśli świadomie jesteś w fazie RED cyklu TDD i czekasz na decyzję użytkownika, napisz to wprost.'
        $hint
        '--- ostatnie linie wyniku ---'
        (Get-LastLines $result.Output 40)
    ) -join "`n")
}
exit 0
