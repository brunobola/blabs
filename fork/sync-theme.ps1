# Copia o tema BolaLabs (projeto bolalabs-theme) para dentro do Blabs, tal como é publicado:
# "BolaLabs" (cores, tipo e CSS) e "BolaLabs Palette" (só cores e tipo). O tema já sabe distinguir o
# Blabs (atributo data-sidebar-brand na ligação da marca), por isso não se adapta nada aqui. A
# coleção "BolaLabs" é acrescentada no código (apps/web/src/fork/blabsThemes.ts), não no ficheiro.
#
#   pwsh -NoProfile -File fork/sync-theme.ps1
#   pwsh -NoProfile -File fork/sync-theme.ps1 -Source <pasta do projeto do tema>
[CmdletBinding()]
param(
    # Por omissão, o projeto do tema ao lado deste repositório (nome novo ou antigo da pasta).
    [string]$Source
)
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$target = Join-Path $root 'apps\web\src\fork\themes'
if (-not $Source) {
    $parent = Split-Path -Parent $root
    $Source = @('bolalabs-theme', 't3-code-labs') |
        ForEach-Object { Join-Path $parent $_ } |
        Where-Object { Test-Path (Join-Path $_ 'bolalabs.json') } |
        Select-Object -First 1
    if (-not $Source) { throw "Não encontrei o projeto do tema ao lado deste repositório. Indica-o com -Source." }
}

# O CSS de um tema tem um limite no T3 Code (packages/contracts/src/server.ts).
$cssLimit = 100000

function Copy-Theme([string]$file, [string]$expectedName, [bool]$needsBrandHook) {
    $path = Join-Path $Source $file
    if (-not (Test-Path $path)) { throw "Não encontrei $path." }
    $raw = [IO.File]::ReadAllText($path, [Text.UTF8Encoding]::new($false))
    $theme = $raw | ConvertFrom-Json -AsHashtable
    if ($theme.name -ne $expectedName) { throw "$file chama-se '$($theme.name)', esperava '$expectedName'." }
    if ($theme.ContainsKey('id') -or $theme.ContainsKey('collection')) {
        throw "$file traz id ou collection: o id vem do nome e a coleção é do Blabs."
    }
    $css = [string]$theme.css
    if ($css.Length -gt $cssLimit) { throw "$file tem $($css.Length) caracteres de CSS (limite $cssLimit)." }
    if ($needsBrandHook -and -not $css.Contains('[data-sidebar-brand]')) {
        throw "$file não usa [data-sidebar-brand]: no Blabs, o cabeçalho voltaria a escrever T3 Code."
    }
    # Igual ao publicado, só com fins de linha LF como o resto do repositório.
    $text = $raw -replace "`r`n", "`n"
    if (-not $text.EndsWith("`n")) { $text += "`n" }
    $out = Join-Path $target $file
    [IO.File]::WriteAllText($out, $text, [Text.UTF8Encoding]::new($false))
    Write-Host "Copiado $out ($($css.Length) caracteres de CSS)"
}

New-Item -ItemType Directory -Force $target | Out-Null
Copy-Theme 'bolalabs.json' 'BolaLabs' $true
Copy-Theme 'bolalabs-palette.json' 'BolaLabs Palette' $false

$commit = git -C $Source describe --tags --always 2>$null
if ($LASTEXITCODE -eq 0) { Write-Host "Origem: $Source @ $commit" }
