# Compila e instala a build privada "T3 Code Labs" a partir do main deste fork.
# A Labs instala-se ao lado da app oficial (pasta, perfil, T3 home e atalho próprios) e liga-se
# ao servidor da app oficial como ambiente remoto. A app oficial e as atualizações dela não mudam.
#
#   pwsh -NoProfile -File fork/release.ps1          # verifica, compila e instala o main atual
#   pwsh -NoProfile -File fork/release.ps1 -Sync    # junta primeiro o original (upstream/main)
#
# Opções: -SkipChecks (não corre check:changed), -NoInstall (só compila).
[CmdletBinding()]
param(
    [switch]$Sync,
    [switch]$SkipChecks,
    [switch]$NoInstall
)
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$vp = Join-Path $PSScriptRoot 'vp.ps1'
$outputDir = Join-Path $root 'release\labs'
$installDir = Join-Path $env:LOCALAPPDATA 'Programs\t3code-labs'
$labsExe = Join-Path $installDir 'T3 Code Labs.exe'
$officialMonitor = Join-Path $env:LOCALAPPDATA 'Programs\t3-code-desktop\resources\resource-monitor\t3-resource-monitor.exe'

function Write-Step([string]$message) { Write-Host "==> $message" -ForegroundColor Cyan }
function Invoke-Checked([string]$what, [scriptblock]$command) {
    & $command
    if ($LASTEXITCODE -ne 0) { throw "$what falhou (código $LASTEXITCODE)." }
}

Set-Location $root

$branch = (git rev-parse --abbrev-ref HEAD).Trim()
if ($branch -ne 'main') { throw "A release sai do main. Ramo atual: $branch." }
if (git status --porcelain) { throw 'Há alterações por gravar. Grava-as ou guarda-as antes da release.' }

if ($Sync) {
    Write-Step 'A juntar o original (upstream/main)'
    Invoke-Checked 'git fetch upstream' { git fetch upstream }
    $incoming = (git rev-list --count main..upstream/main).Trim()
    if ($incoming -eq '0') {
        Write-Host 'O main já tem tudo o que está no original.'
    } else {
        Write-Host "$incoming commits novos no original."
        git merge --no-edit upstream/main
        if ($LASTEXITCODE -ne 0) {
            git merge --abort
            throw 'O merge tem conflitos. Nada mudou. Resolve-os à mão (ver .claude/rules/fork.md) e corre de novo.'
        }
        Invoke-Checked 'Instalar dependências' { pwsh -NoProfile -File $vp i }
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

# O monitor de recursos é Rust. Sem Rust e Visual Studio Build Tools, usa o da app oficial, compilado
# do mesmo código. A Labs só o usa se o "Local environment" for ligado nela.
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
$version = "$desktopVersion-labs.$(Get-Date -Format yyyyMMddHHmm)"
$commit = (git rev-parse --short=12 HEAD).Trim()
Write-Step "A compilar T3 Code Labs $version ($commit)"

# Sem repositório de atualizações: a Labs nunca lê o feed da app oficial.
$env:GITHUB_REPOSITORY = $null
$env:T3CODE_DESKTOP_UPDATE_REPOSITORY = $null
$env:T3CODE_DESKTOP_FLAVOR = 'labs'
# As builds oficiais do Windows não trazem a cache de arranque do servidor (são compiladas fora do
# Windows). Gerada aqui, ultrapassa o limite de ficheiros que a validação do instalador aceita.
$env:T3CODE_DESKTOP_UNTRUSTED_BUNDLE = 'true'
try {
    Invoke-Checked 'A compilação' {
        pwsh -NoProfile -File $vp run dist:desktop:artifact --platform win --target nsis --arch x64 `
            --build-version $version --output-dir release/labs
    }
} finally {
    $env:T3CODE_DESKTOP_FLAVOR = $null
    $env:T3CODE_DESKTOP_UNTRUSTED_BUNDLE = $null
    $env:T3CODE_DESKTOP_REUSE_RESOURCE_MONITOR = $null
}

$installer = Join-Path $outputDir "T3-Code-Labs-$version-x64.exe"
if (-not (Test-Path $installer)) { throw "Não encontrei o instalador $installer." }
Write-Host "Instalador: $installer"

# Guarda só os três instaladores mais recentes.
Get-ChildItem $outputDir -Filter 'T3-Code-Labs-*' |
    Sort-Object LastWriteTime -Descending |
    Group-Object { $_.Name -replace '\.(exe|exe\.blockmap)$', '' } |
    Select-Object -Skip 3 |
    ForEach-Object { $_.Group | Remove-Item -Force }

if ($NoInstall) { return }

Write-Step 'A instalar (a app oficial não é tocada)'
$process = Start-Process -FilePath $installer -ArgumentList '/S' -PassThru -Wait
if ($process.ExitCode -ne 0) { throw "O instalador terminou com o código $($process.ExitCode)." }

$installed = Get-ChildItem HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall |
    ForEach-Object { Get-ItemProperty $_.PSPath } |
    Where-Object { $_.DisplayName -like 'T3 Code Labs*' } |
    Select-Object -First 1
if (-not $installed -or $installed.DisplayVersion -ne $version) {
    throw "A versão instalada não é $version (encontrei: $($installed.DisplayVersion))."
}
Write-Host "T3 Code Labs $version instalada em $installDir." -ForegroundColor Green

if (-not (Get-Process -Name 'T3 Code Labs' -ErrorAction SilentlyContinue)) {
    Start-Process -FilePath $labsExe
}
