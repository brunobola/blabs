# Verifica se o fork pode ficar público. Só lê: não muda ficheiros, commits nem definições.
#
#   pwsh -NoProfile -File fork/prepublish-check.ps1               # compara main com upstream/main
#   pwsh -NoProfile -File fork/prepublish-check.ps1 -Ref HEAD
#
# Olha só para o que é do fork (commits em upstream/main..main): o original já é público.
# Termina com código 1 se houver bloqueios. Os e-mails aparecem mascarados.
[CmdletBinding()]
param(
    [string]$Ref = 'main',
    [string]$Upstream = 'upstream/main'
)
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$self = 'fork/prepublish-check.ps1'
$script:blockers = 0
$script:warnings = 0

function Write-Section([string]$title) { Write-Host "`n== $title" -ForegroundColor Cyan }
function Write-Ok([string]$message) { Write-Host "  [OK] $message" -ForegroundColor Green }
function Write-Blocker([string]$message) {
    $script:blockers++
    Write-Host "  [BLOQUEIO] $message" -ForegroundColor Red
}
function Write-Warn([string]$message) {
    $script:warnings++
    Write-Host "  [AVISO] $message" -ForegroundColor Yellow
}
function Hide-Email([string]$email) {
    $local = ($email -split '@')[0]
    return "$($local.Substring(0, [Math]::Min(3, $local.Length)))***@***"
}
function Test-NoReply([string]$email) {
    return $email -match '@users\.noreply\.github\.com$' -or $email -eq 'noreply@github.com'
}

git rev-parse --verify --quiet $Upstream *> $null
if ($LASTEXITCODE -ne 0) { throw "Não encontrei $Upstream. Corre primeiro: git fetch upstream" }
$range = "$Upstream..$Ref"
$forkCommits = @(git log --format='%h' $range)
Write-Host "Fork: $($forkCommits.Count) commits em $range."

Write-Section 'E-mails dos commits do fork'
$personal = @{}
foreach ($line in git log --format='%h%x09%ae%x09%ce' $range) {
    $sha, $author, $committer = $line -split "`t"
    foreach ($email in @($author, $committer) | Select-Object -Unique) {
        if (-not (Test-NoReply $email)) {
            $masked = Hide-Email $email
            if (-not $personal.ContainsKey($masked)) { $personal[$masked] = [System.Collections.Generic.List[string]]::new() }
            $personal[$masked].Add($sha)
        }
    }
}
if ($personal.Count -eq 0) {
    Write-Ok 'Todos os commits do fork usam um endereço noreply do GitHub.'
} else {
    foreach ($entry in $personal.GetEnumerator()) {
        $shas = $entry.Value | Select-Object -First 5
        $more = if ($entry.Value.Count -gt 5) { " e mais $($entry.Value.Count - 5)" } else { '' }
        Write-Blocker "$($entry.Key) em $($entry.Value.Count) commits ($($shas -join ', ')$more). Reescrever com git filter-repo --mailmap num clone novo (ver Publicar em .claude/rules/fork.md)."
    }
}

Write-Section 'Segredos'
$secretNames = '(^|/)\.env(\.[\w-]+)?$|\.(pem|key|p12|pfx|keystore|jks)$|(^|/)id_(rsa|ed25519|ecdsa)$|credentials[^/]*\.json$|(^|/)\.npmrc$'
$allowedNames = '\.env\.example$|\.env\.sample$'
$secretContent = @(
    'ghp_[A-Za-z0-9]{36}', 'github_pat_[A-Za-z0-9_]{40,}', 'gho_[A-Za-z0-9]{36}',
    'sk-ant-[A-Za-z0-9_-]{20,}', 'sk-[A-Za-z0-9]{40,}', 'AKIA[0-9A-Z]{16}', 'xox[abprs]-[A-Za-z0-9-]{10,}',
    '-----BEGIN [A-Z ]*PRIVATE KEY-----', '(?i)(api[_-]?key|secret|token|password)\s*[:=]\s*["''][A-Za-z0-9_\-]{20,}["'']'
) -join '|'
$addedNames = @(git log --format= --name-only --diff-filter=A $range | Where-Object { $_ } | Sort-Object -Unique)
$badNames = @($addedNames | Where-Object { $_ -match $secretNames -and $_ -notmatch $allowedNames })
foreach ($name in $badNames) { Write-Blocker "Ficheiro com nome de segredo no histórico do fork: $name" }

# Linhas acrescentadas pelos commits do fork, com o ficheiro de cada uma.
$addedLines = [System.Collections.Generic.List[object]]::new()
$currentFile = $null
foreach ($line in git log --format= -p --no-color --no-ext-diff --unified=0 $range) {
    if ($line -match '^\+\+\+ b/(.+)$') { $currentFile = $Matches[1]; continue }
    if ($line.StartsWith('+') -and -not $line.StartsWith('+++') -and $currentFile -ne $self) {
        $addedLines.Add([pscustomobject]@{ File = $currentFile; Text = $line.Substring(1) })
    }
}
# O git log -p não mostra o que os merges mudam (resoluções de conflitos). O diff líquido do fork
# contra o original apanha-o, incluindo o que os merges acrescentaram.
$currentFile = $null
foreach ($line in git diff --no-color --no-ext-diff --unified=0 "$Upstream...$Ref") {
    if ($line -match '^\+\+\+ b/(.+)$') { $currentFile = $Matches[1]; continue }
    if ($line.StartsWith('+') -and -not $line.StartsWith('+++') -and $currentFile -ne $self) {
        $addedLines.Add([pscustomobject]@{ File = $currentFile; Text = $line.Substring(1) })
    }
}
# Ficheiros binários não têm linhas para analisar: só passam os do próprio fork (ícones da marca e
# capturas do README, feitas com dados de demonstração).
$binaryAllowed = '^(assets/fork/|\.github/media/)'
foreach ($line in git diff --numstat "$Upstream...$Ref") {
    $parts = $line -split "`t", 3
    if ($parts.Count -eq 3 -and $parts[0] -eq '-' -and $parts[2] -notmatch $binaryAllowed) {
        Write-Blocker "Ficheiro binário que não consigo analisar: $($parts[2]). Confirmar à mão ou tirá-lo."
    }
}
$secretHits = @($addedLines | Where-Object { $_.Text -match $secretContent } | ForEach-Object File | Sort-Object -Unique)
foreach ($file in $secretHits) { Write-Blocker "Possível segredo numa linha acrescentada pelo fork em $file (ver com git log -p $range -- $file)." }
if ($badNames.Count -eq 0 -and $secretHits.Count -eq 0) { Write-Ok 'Nenhum segredo encontrado nos commits do fork.' }

Write-Section 'Caminhos locais'
# Só caminhos desta máquina: a pasta de trabalho e o perfil real (os testes usam utilizadores inventados).
$profileName = [regex]::Escape($env:USERNAME)
$localPath = '(?i)\b[A-Z]:\\(\\)?Implementacoes\b|\b[A-Z]:\\(\\)?Users\\(\\)?' + $profileName + '\b'
$changed = @(git diff --name-only --diff-filter=AMR "$Upstream...$Ref" | Where-Object { $_ -and $_ -ne $self })
$currentHits = @()
foreach ($file in $changed) {
    $content = git show "${Ref}:$file" 2>$null
    if ($LASTEXITCODE -eq 0 -and ($content -match $localPath)) { $currentHits += $file }
}
foreach ($file in $currentHits) { Write-Blocker "Caminho local (D:\Implementacoes ou C:\Users\...) em $file." }
$historyHits = @($addedLines | Where-Object { $_.Text -match $localPath } | ForEach-Object File | Sort-Object -Unique |
    Where-Object { $currentHits -notcontains $_ })
foreach ($file in $historyHits) { Write-Warn "Caminho local só no histórico de ${file}: fica visível nos commits antigos." }
if ($currentHits.Count -eq 0 -and $historyHits.Count -eq 0) { Write-Ok 'Nenhum caminho local nos ficheiros do fork.' }

Write-Section 'GitHub Actions'
$workflows = @(git ls-tree -r --name-only $Ref -- .github/workflows | Where-Object { $_ -match '\.ya?ml$' })
$scheduled = @($workflows | Where-Object { (git show "${Ref}:$_") -match '^\s*schedule:' })
$repository = ''
$configPath = Join-Path $PSScriptRoot 'blabs.config.json'
if (Test-Path $configPath) { $repository = "$((Get-Content -Raw $configPath | ConvertFrom-Json).updateRepository)".Trim() }
if ($workflows.Count -eq 0) {
    Write-Ok 'Sem workflows.'
} else {
    $message = "$($workflows.Count) workflows do original ($($scheduled.Count) agendados: $(($scheduled | ForEach-Object { Split-Path -Leaf $_ }) -join ', '))."
    $enabled = $null
    if ($repository -and (Get-Command gh -ErrorAction SilentlyContinue)) {
        $enabled = gh api "repos/$repository/actions/permissions" --jq .enabled 2>$null
        if ($LASTEXITCODE -ne 0) { $enabled = $null }
    }
    if ("$enabled" -eq 'true') {
        Write-Blocker "$message As Actions estão ligadas em $repository. Desligar: gh api -X PUT repos/$repository/actions/permissions -F enabled=false"
    } elseif ("$enabled" -eq 'false') {
        Write-Ok "$message As Actions estão desligadas em $repository."
    } else {
        Write-Warn "$message Desligar as Actions no repositório público logo depois de o criar: gh api -X PUT repos/<owner>/<repo>/actions/permissions -F enabled=false"
    }
}

Write-Section 'README, licença e marca'
$publicReadme = '.github/README.md'
git cat-file -e "${Ref}:$publicReadme" 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Blocker "Falta $publicReadme. O GitHub mostra-o em vez do README.md da raiz, que é o do T3 Code."
} else {
    $readme = (git show "${Ref}:$publicReadme") -join "`n"
    if ($readme -notmatch 'unofficial') { Write-Blocker "$publicReadme não diz que o Blabs é não oficial." }
    if ($readme -match 'OWNER/REPO') {
        Write-Blocker "$publicReadme ainda tem OWNER/REPO. Trocar pelo repositório público$(if ($repository) { " ($repository)" })."
    }
    if ($readme -match 'unofficial' -and $readme -notmatch 'OWNER/REPO') { Write-Ok "$publicReadme existe e diz que o Blabs é não oficial." }
}
if ((git show "${Ref}:README.md") -match '<h1 align="center">T3 Code</h1>') {
    Write-Host '  [INFO] O README.md da raiz continua a ser o do T3 Code. Está bem: o GitHub mostra o .github/README.md.'
}
git diff --quiet $Upstream $Ref -- LICENSE
if ($LASTEXITCODE -ne 0) { Write-Blocker 'O LICENSE mudou em relação ao original. Tem de manter o aviso da T3 Tools, Inc.' } else { Write-Ok 'LICENSE igual ao original.' }
git cat-file -e "${Ref}:NOTICE.md" 2>$null
if ($LASTEXITCODE -ne 0) { Write-Warn 'Falta NOTICE.md.' } else { Write-Ok 'NOTICE.md existe.' }

Write-Host ''
if ($script:blockers -gt 0) {
    Write-Host "$($script:blockers) bloqueios, $($script:warnings) avisos. Ainda não publicar." -ForegroundColor Red
    exit 1
}
Write-Host "Sem bloqueios ($($script:warnings) avisos)." -ForegroundColor Green
