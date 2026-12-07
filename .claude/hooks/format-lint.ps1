# PostToolUse (Edit|Write|MultiEdit): formatuje zmieniony plik, potem go lintuje.
# Narzędzie wybierane po rozszerzeniu z project.json -> tools (np. TS: Biome, Python: Ruff, PHP: PHPCS).
# Formatowanie nigdy nie blokuje. Błędy lintera wracają do agenta (exit 2), żeby od razu je poprawił.
. "$PSScriptRoot\_common.ps1"

$hook = Read-HookInput
$file = [string]$hook.tool_input.file_path
if ([string]::IsNullOrWhiteSpace($file) -or -not (Test-Path $file -PathType Leaf)) { exit 0 }
if (Test-IgnoredPath $file) { exit 0 }

$config = Get-ProjectConfig
if (-not $config) { exit 0 }
$tool = Get-ToolForFile $config $file
if (-not $tool) { exit 0 }

$quoted = '"' + $file + '"'

if ($tool.format) {
    $null = Invoke-ProjectCommand (([string]$tool.format).Replace('{file}', $quoted))
}

if ($tool.lint) {
    $result = Invoke-ProjectCommand (([string]$tool.lint).Replace('{file}', $quoted))
    if ($result.Code -ne 0) {
        Exit-Blocked ("Linter zgłosił problemy w $file.`n" +
            "Popraw problemy w kodzie, który zmieniałeś. Starsze problemy w innych miejscach pliku tylko wymień w podsumowaniu (nie rozszerzaj zakresu zmian).`n" +
            (Get-LastLines $result.Output 30))
    }
}
exit 0
