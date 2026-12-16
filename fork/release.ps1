# Compila e instala o Blabs, a app desktop deste fork, a partir do main.
# O Blabs instala-se ao lado da app oficial (pasta, perfil, T3 home e atalho próprios) e liga-se
# ao servidor da app oficial como ambiente remoto. A app oficial e as atualizações dela não mudam.
#
#   pwsh -NoProfile -File fork/release.ps1          # verifica, compila e instala o main atual
#   pwsh -NoProfile -File fork/release.ps1 -Sync    # junta primeiro o original (upstream/main)
#   pwsh -NoProfile -File fork/release.ps1 -Publish # também cria a release no GitHub do Blabs
#
# Opções: -SkipChecks (não corre check:changed), -NoInstall (só compila).
#
# Releases: -Publish cria a release no "updateRepository" (owner/repo) de fork/blabs.config.json.
# Só com "allowUnsignedUpdates": true a compilação lê as atualizações dessas releases e a release
# leva também o .blockmap e o latest.yml; sem isso, leva só o instalador. A primeira release usa
# fork/first-release-notes.md como notas, se existir.
[CmdletBinding()]
param(
    [switch]$Sync,
    [switch]$SkipChecks,
    [switch]$NoInstall,
    [switch]$Publish
)
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$vp = Join-Path $PSScriptRoot 'vp.ps1'
$configPath = Join-Path $PSScriptRoot 'blabs.config.json'
$outputDir = Join-Path $root 'release\blabs'
$installDir = Join-Path $env:LOCALAPPDATA 'Programs\blabs'
$blabsExe = Join-Path $installDir 'Blabs.exe'
$officialMonitor = Join-Path $env:LOCALAPPDATA 'Programs\t3-code-desktop\resources\resource-monitor\t3-resource-monitor.exe'

function Write-Step([string]$message) { Write-Host "==> $message" -ForegroundColor Cyan }
function Invoke-Checked([string]$what, [scriptblock]$command) {
    & $command
    if ($LASTEXITCODE -ne 0) { throw "$what falhou (código $LASTEXITCODE)." }
}

function Get-PublishRemote([string]$repository) {
    foreach ($name in git remote) {
        $url = (git remote get-url $name).Trim()
        if ($url -match "github\.com[:/]$([regex]::Escape($repository))(\.git)?/?$") { return $name }
    }
    return $null
}

# Notas da release: os commits próprios do fork desde a release anterior. Os merges do original
# resumem-se a uma linha, sem listar o que trouxeram.
function New-ReleaseNotes([string]$previousTag) {
    $lines = [System.Collections.Generic.List[string]]::new()
    if ($previousTag) {
        $range = "$previousTag..HEAD"
        $lines.Add("Changes since $previousTag.")
    } else {
        $range = 'HEAD'
        $base = (git merge-base HEAD upstream/main).Trim().Substring(0, 10)
        # Na estreia, a lista de commits do fork é longa e interna: vale o texto escrito à mão.
        $firstNotes = Join-Path $PSScriptRoot 'first-release-notes.md'
        if (Test-Path $firstNotes) {
            return ((Get-Content -Raw $firstNotes).TrimEnd() -replace '\{base\}', $base) + "`n"
        }
        $lines.Add("First Blabs release, based on T3 Code $base.")
    }
    $lines.Add('')
    if ($previousTag) {
        foreach ($merge in git log --merges --format='%P' $range) {
            $upstreamParent = ($merge -split ' ')[1]
            git merge-base --is-ancestor $upstreamParent upstream/main
            if ($LASTEXITCODE -eq 0) {
                $lines.Add("- Synced with T3 Code $($upstreamParent.Substring(0, 10))")
            }
        }
    }
    foreach ($commit in git log --no-merges --format='- %s (%h)' $range --not upstream/main) {
        $lines.Add($commit)
    }
    $lines.Add('')
    $lines.Add('Blabs is an unofficial fork of T3 Code. It is not affiliated with, endorsed by, or maintained by T3 Tools, Inc.')
    return $lines -join "`n"
}

Set-Location $root

$branch = (git rev-parse --abbrev-ref HEAD).Trim()
if ($branch -ne 'main') { throw "A release sai do main. Ramo atual: $branch." }
if (git status --porcelain) { throw 'Há alterações por gravar. Grava-as ou guarda-as antes da release.' }

$updateRepository = ''
$allowUnsignedUpdates = $false
if (Test-Path $configPath) {
    $blabsConfig = Get-Content -Raw $configPath | ConvertFrom-Json
    $updateRepository = "$($blabsConfig.updateRepository)".Trim()
    $allowUnsignedUpdates = $blabsConfig.allowUnsignedUpdates -eq $true
}
if ($updateRepository -and $updateRepository -notmatch '^[\w.-]+/[\w.-]+$') {
    throw "updateRepository em fork/blabs.config.json tem de ser owner/repo (está: $updateRepository)."
}
if ($Publish) {
    if (-not $updateRepository) {
        throw @'
-Publish precisa do repositório público do Blabs. Falta "updateRepository" em fork/blabs.config.json.
  1. Cria o repositório público (ver "Publicar" em .claude/rules/fork.md).
  2. Escreve-o no ficheiro, por exemplo { "updateRepository": "owner/blabs" }, e grava o commit.
  3. Corre de novo: pwsh -NoProfile -File fork/release.ps1 -Sync -Publish
'@
    }
    if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw 'Falta o GitHub CLI (gh).' }
    Invoke-Checked 'gh auth status' { gh auth status --hostname github.com *> $null }
    $visibility = (gh repo view $updateRepository --json visibility --jq .visibility)
    if ($LASTEXITCODE -ne 0) { throw "Não encontrei o repositório $updateRepository no GitHub." }
    if ("$visibility".Trim() -ne 'PUBLIC') {
        Write-Warning "$updateRepository não é público: as instalações não conseguem ler as atualizações sem token."
    }
    $publishRemote = Get-PublishRemote $updateRepository
    if (-not $publishRemote) {
        throw "Nenhum remote aponta para $updateRepository. Junta-o: git remote add public https://github.com/$updateRepository.git"
    }
}

if ($Sync) {
    Write-Step 'A juntar o original (upstream/main)'
    Invoke-Checked 'git fetch upstream' { git fetch upstream }
    $incoming = (git rev-list --count main..upstream/main).Trim()
    if ($incoming -eq '0') {
        Write-Host 'O main já tem tudo o que está no original.'
    } else {
        Write-Host "$incoming commits novos no original."
        # As traduções são conjuntos de chaves: o fork/i18n-merge.mjs junta-as sem conflitos.
        # A configuração é local (não vai no repositório), por isso garante-se aqui em cada clone.
        # A política de segurança e os modelos de issues do Blabs ficam sempre na versão do fork.
        git config merge.blabs-i18n.driver 'node fork/i18n-merge.mjs %O %A %B'
        git config merge.blabs-ours.driver true
        $attributes = git rev-parse --git-path info/attributes
        New-Item -ItemType Directory -Force (Split-Path $attributes) | Out-Null
        foreach ($rule in 'apps/*/src/i18n/translations/*.json merge=blabs-i18n',
            '.github/SECURITY.md merge=blabs-ours', '.github/ISSUE_TEMPLATE/config.yml merge=blabs-ours',
            '.github/pull_request_template.md merge=blabs-ours') {
            if (-not ((Test-Path $attributes) -and ((Get-Content $attributes) -contains $rule))) {
                Add-Content -Path $attributes -Value $rule
            }
        }
        git merge --no-edit upstream/main
        if ($LASTEXITCODE -ne 0) {
            git merge --abort
            throw 'O merge tem conflitos. Nada mudou. Resolve-os à mão (ver .claude/rules/fork.md) e corre de novo.'
        }
        Invoke-Checked 'Instalar dependências' { pwsh -NoProfile -File $vp i }
        Invoke-Checked 'i18n:check' { pwsh -NoProfile -File $vp run i18n:check }
    }
}

if (-not $SkipChecks) {
    Write-Step 'A verificar as alterações do fork (check:changed)'
    Invoke-Checked 'check:changed' { pwsh -NoProfile -File $vp run check:changed upstream/main }
}

if ($Sync -and ((git rev-list --count origin/main..main).Trim() -ne '0')) {
    Write-Step 'A enviar o main atualizado para o origin'
    Invoke-Checked 'git push' { git push origin main }
}

# A release aponta para o commit compilado, que tem de existir no repositório público.
if ($Publish) {
    Invoke-Checked "git fetch $publishRemote" { git fetch --quiet --tags $publishRemote }
    $commitFull = (git rev-parse HEAD).Trim()
    git merge-base --is-ancestor $commitFull "$publishRemote/main"
    if ($LASTEXITCODE -ne 0) {
        throw "O main ainda não está em $publishRemote. Envia-o primeiro: git push $publishRemote main"
    }
}

# O monitor de recursos é Rust. Sem Rust e Visual Studio Build Tools, usa o da app oficial, compilado
# do mesmo código. O Blabs só o usa se o "Local environment" for ligado nela.
$env:T3CODE_DESKTOP_REUSE_RESOURCE_MONITOR = $null
if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
    if (-not (Test-Path $officialMonitor)) {
        throw "Falta Rust e não encontrei o monitor da app oficial em $officialMonitor."
    }
    $monitorDir = Join-Path $root 'native\resource-monitor\target\x86_64-pc-windows-msvc\release'
    New-Item -ItemType Directory -Force $monitorDir | Out-Null
    Copy-Item $officialMonitor $monitorDir -Force
    $env:T3CODE_DESKTOP_REUSE_RESOURCE_MONITOR = 'true'
}

$desktopVersion = (Get-Content -Raw (Join-Path $root 'apps\desktop\package.json') | ConvertFrom-Json).version
$version = "$desktopVersion-blabs.$(Get-Date -Format yyyyMMddHHmm)"
$commit = (git rev-parse --short=12 HEAD).Trim()
Write-Step "A compilar o Blabs $version ($commit)"

# O Blabs nunca lê o feed da app oficial: só o do seu repositório, quando há um configurado.
$env:GITHUB_REPOSITORY = $null
$env:T3CODE_DESKTOP_UPDATE_REPOSITORY = $null
# Sem "allowUnsignedUpdates" a build não traz feed: as releases publicam-se na mesma e quem usa
# o Blabs transfere as versões novas à mão.
$env:BLABS_UPDATE_REPOSITORY = if ($allowUnsignedUpdates) { $updateRepository } else { $null }
# Sem assinatura de código, quem publicar releases nesse repositório instala código em todas as
# máquinas. Só com "allowUnsignedUpdates": true em fork/blabs.config.json, decidido de propósito.
$env:BLABS_ALLOW_UNSIGNED_UPDATES = if ($allowUnsignedUpdates) { 'true' } else { $null }
$env:T3CODE_DESKTOP_FLAVOR = 'blabs'
# As builds oficiais do Windows não trazem a cache de arranque do servidor (são compiladas fora do
# Windows). Gerada aqui, ultrapassa o limite de ficheiros que a validação do instalador aceita.
$env:T3CODE_DESKTOP_UNTRUSTED_BUNDLE = 'true'
try {
    Invoke-Checked 'A compilação' {
        pwsh -NoProfile -File $vp run dist:desktop:artifact --platform win --target nsis --arch x64 `
            --build-version $version --output-dir release/blabs
    }
} finally {
    $env:T3CODE_DESKTOP_FLAVOR = $null
    $env:BLABS_UPDATE_REPOSITORY = $null
    $env:BLABS_ALLOW_UNSIGNED_UPDATES = $null
    $env:T3CODE_DESKTOP_UNTRUSTED_BUNDLE = $null
    $env:T3CODE_DESKTOP_REUSE_RESOURCE_MONITOR = $null
}

$installer = Join-Path $outputDir "Blabs-$version-x64.exe"
if (-not (Test-Path $installer)) { throw "Não encontrei o instalador $installer." }
Write-Host "Instalador: $installer"

# Guarda só os três instaladores mais recentes. A ordem vem da data na versão: o electron-builder
# pode dar ao instalador uma data de ficheiro fixa, e o instalador acabado de compilar fica sempre.
$current = "Blabs-$version-x64"
Get-ChildItem $outputDir -Filter 'Blabs-*' |
    Group-Object { $_.Name -replace '\.(exe|exe\.blockmap)$', '' } |
    Sort-Object @{ Expression = { $_.Name -ne $current } },
        @{ Expression = { $_.Name -replace '^.*-blabs\.(\d+)-.*$', '$1' }; Descending = $true } |
    Select-Object -Skip 3 |
    ForEach-Object { $_.Group | Remove-Item -Force }

if (-not $NoInstall) {
    Write-Step 'A instalar (a app oficial não é tocada)'
    $process = Start-Process -FilePath $installer -ArgumentList '/S' -PassThru -Wait
    if ($process.ExitCode -ne 0) { throw "O instalador terminou com o código $($process.ExitCode)." }

    $installed = Get-ChildItem HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall |
        ForEach-Object { Get-ItemProperty $_.PSPath } |
        Where-Object { $_.DisplayName -like 'Blabs *' } |
        Select-Object -First 1
    if (-not $installed -or $installed.DisplayVersion -ne $version) {
        throw "A versão instalada não é $version (encontrei: $($installed.DisplayVersion))."
    }
    Write-Host "Blabs $version instalado em $installDir." -ForegroundColor Green
}

if ($Publish) {
    Write-Step "A publicar a release v$version em $updateRepository"
    $assets = @($installer)
    if ($allowUnsignedUpdates) {
        $blockmap = "$installer.blockmap"
        $latestYml = Join-Path $outputDir 'latest.yml'
        foreach ($file in @($blockmap, $latestYml)) {
            if (-not (Test-Path $file)) { throw "Não encontrei $file. A compilação tinha o feed configurado?" }
        }
        if ((Get-Content -Raw $latestYml) -notmatch "(?m)^version: $([regex]::Escape($version))\s*$") {
            throw "O latest.yml não é da versão $version."
        }
        $assets += $blockmap, $latestYml
    }

    $previousTag = "$(gh release view --repo $updateRepository --json tagName --jq .tagName 2>$null)".Trim()
    if ($LASTEXITCODE -ne 0) { $previousTag = '' }
    # A tag vem do GitHub: só uma tag de release do Blabs que exista aqui entra nos comandos git.
    if ($previousTag -and ($previousTag -notmatch '^v[0-9A-Za-z.+-]+$' -or
            -not (git rev-parse --verify --quiet "refs/tags/$previousTag^{commit}"))) {
        Write-Warning "Ignorei a tag anterior '$previousTag': não é uma tag de release válida neste clone."
        $previousTag = ''
    }
    $notesFile = Join-Path $outputDir "notes-$version.md"
    New-ReleaseNotes $previousTag | Set-Content -Encoding utf8 $notesFile
    # gh drops large uploads on some networks; curl sends the same file in one request and
    # holds up. The release stays a draft until every file is there.
    $draftTag = ''
    try {
        $draftUrl = (gh release create "v$version" --draft --repo $updateRepository `
                --target $commitFull --title "Blabs $version" --notes-file $notesFile)
        if ($LASTEXITCODE -ne 0) { throw "gh release create falhou (código $LASTEXITCODE)." }
        $draftTag = ("$draftUrl".Trim() -split '/')[-1]
        $releaseId = "$(gh api "repos/$updateRepository/releases/tags/$draftTag" --jq .id 2>$null)".Trim()
        if (-not $releaseId) {
            $releaseId = "$(gh api "repos/$updateRepository/releases" --jq ".[] | select(.draft and .name == \"Blabs $version\") | .id")".Trim()
        }
        if ($releaseId -notmatch '^\d+$') { throw "Não encontrei o rascunho da release v$version." }
        $token = "$(gh auth token)".Trim()
        foreach ($asset in $assets) {
            $name = [uri]::EscapeDataString((Split-Path -Leaf $asset))
            $code = curl.exe -sS -o NUL -w '%{http_code}' --retry 3 -H "Authorization: Bearer $token" `
                -H 'Content-Type: application/octet-stream' --data-binary "@$asset" `
                "https://uploads.github.com/repos/$updateRepository/releases/$releaseId/assets?name=$name"
            if ($code -ne '201') { throw "O envio de $asset falhou (HTTP $code)." }
        }
        Invoke-Checked 'gh release edit' {
            gh release edit $draftTag --repo $updateRepository --tag "v$version" --draft=false --latest | Out-Null
        }
        $draftTag = ''
    } finally {
        Remove-Item -Force $notesFile -ErrorAction SilentlyContinue
        if ($draftTag) { gh release delete $draftTag --repo $updateRepository --yes 2>$null | Out-Null }
    }
    Write-Host "Release publicada: https://github.com/$updateRepository/releases/tag/v$version" -ForegroundColor Green
}

if (-not $NoInstall -and -not (Get-Process -Name 'Blabs' -ErrorAction SilentlyContinue)) {
    Start-Process -FilePath $blabsExe
}
