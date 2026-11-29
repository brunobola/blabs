# Copia o tema BolaLabs (projeto t3-code-labs) para dentro do Blabs, como dois temas embutidos:
# "BolaLabs" (cores, tipo e CSS) e "BolaLabs Palette" (só cores e tipo).
# Adapta o CSS ao Blabs: o cabeçalho deixa de escrever "T3 Code" e o selo "Labs" passa a ser só o
# ponto que sinaliza o estado das threads. Pode correr-se as vezes que se quiser: o resultado é
# sempre o mesmo para a mesma versão do tema.
#
#   pwsh -NoProfile -File fork/sync-theme.ps1
#   pwsh -NoProfile -File fork/sync-theme.ps1 -Source <pasta do projeto do tema>
[CmdletBinding()]
param(
    # Por omissão, o projeto do tema ao lado deste repositório.
    [string]$Source = (Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) 't3-code-labs')
)
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$target = Join-Path $root 'apps\web\src\fork\themes'
$collection = [ordered]@{ id = 'bolalabs'; label = 'BolaLabs' }

function Read-Theme([string]$name) {
    $path = Join-Path $Source $name
    if (-not (Test-Path $path)) { throw "Não encontrei $path. Indica a pasta do tema com -Source." }
    Get-Content -Raw -Encoding utf8 $path | ConvertFrom-Json -AsHashtable
}

# Substitui uma única ocorrência; se o tema mudou e o padrão já não aparece (ou aparece mais de uma
# vez), pára em vez de gerar um CSS a meio.
function Edit-Once([string]$css, [string]$pattern, [string]$replacement, [string]$what) {
    $found = [regex]::Matches($css, $pattern).Count
    if ($found -ne 1) { throw "Adaptação '$what': esperava 1 ocorrência, encontrei $found." }
    [regex]::Replace($css, $pattern, $replacement.Replace('$', '$$'))
}

# Mantém a ordem das chaves do original e põe id, nome e coleção à frente.
function Write-Theme([hashtable]$theme, [string]$id, [string]$name, [string]$file) {
    $out = [ordered]@{ version = $theme.version; id = $id; name = $name; collection = $collection }
    foreach ($key in 'appearance', 'canvas', 'accent', 'colors', 'variants', 'css') {
        if ($theme.ContainsKey($key)) { $out[$key] = $theme[$key] }
    }
    # LF, como o formatador do repositório deixa os ficheiros (o ConvertTo-Json usa CRLF no Windows).
    $json = ($out | ConvertTo-Json -Depth 10 -EscapeHandling Default) -replace "`r`n", "`n"
    $path = Join-Path $target $file
    [IO.File]::WriteAllText($path, "$json`n", [Text.UTF8Encoding]::new($false))
    Write-Host "Escrito $path ($($out.css.Length) caracteres de CSS)"
}

$full = Read-Theme 't3-code-labs.json'
$palette = Read-Theme 't3-code-labs-palette.json'
$css = [string]$full.css

# O cabeçalho da barra lateral é a única ligação (<a>) que abre uma linha dentro dela. O tema
# procurava-o pelo aria-label "T3 Code home", que é texto do T3 e muda com a língua.
$header = '[data-slot=sidebar] a[href]:first-child'

# 1. O Blabs mostra a sua própria marca: nada de "T3 Code" escrito por CSS nem de selo "Labs" ao
#    lado de "Blabs". Fica o ponto-farol (lima a trabalhar, âmbar quando precisa de ti, vermelho
#    quando falhou), com um halo suave para se ler como sinal e não como texto.
$css = Edit-Once $css `
    'a\[aria-label="T3 Code home"\]\{gap:5px;align-items:center;&>span\{display:none!important\}&::before\{content:"T3 Code";[^}]*\}&::after\{content:"Labs";[^}]*\}\}' `
    ($header + '{gap:7px;align-items:center;&::after{content:"";flex:none;width:7px;height:7px;margin-right:4px;' +
        'border-radius:50%;background:var(--bk,var(--o));' +
        'box-shadow:0 0 0 3px color-mix(in srgb,var(--bk,var(--o)) 22%,transparent)}}') `
    'cabeçalho'

# 2. As outras regras que dependiam do cabeçalho (farol, botões de histórico, pill do ambiente).
$css = $css.Replace('a[aria-label="T3 Code home"]', $header)

if ($css -match 'T3 Code') { throw 'O CSS adaptado ainda menciona "T3 Code".' }
if ($css -match 'content:"[^"]*T3') { throw 'O CSS adaptado ainda escreve texto com "T3".' }
if (([regex]::Matches($css, '\{')).Count -ne ([regex]::Matches($css, '\}')).Count) {
    throw 'O CSS adaptado tem chavetas desequilibradas.'
}
$full.css = $css

New-Item -ItemType Directory -Force $target | Out-Null
Write-Theme $full 'bolalabs' 'BolaLabs' 'bolalabs.json'
Write-Theme $palette 'bolalabs-palette' 'BolaLabs Palette' 'bolalabs-palette.json'

$commit = git -C $Source rev-parse --short HEAD 2>$null
if ($LASTEXITCODE -eq 0) { Write-Host "Origem: $Source @ $commit" }
