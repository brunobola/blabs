# Corre o `vp` deste repositório com a versão de Node que o package.json pede,
# sem alterar o PATH nem a versão ativa do nvm. Exemplo: pwsh fork/vp.ps1 run dev
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$package = Get-Content -Raw (Join-Path $root 'package.json') | ConvertFrom-Json

# Estes valores mudam com as sincronizações e vão parar a caminhos e à linha de comandos.
# [regex]::Match porque, com uma lista, o -match filtra em vez de validar.
$node = [string]$package.engines.node
if (-not [regex]::IsMatch($node, '\A[0-9]+\.[0-9]+\.[0-9]+\z')) {
    throw "Versão de Node inesperada no package.json: $node"
}
$pnpm = [regex]::Match([string]$package.packageManager, '\A(pnpm@[0-9]+\.[0-9]+\.[0-9]+)(\+[A-Za-z0-9.]+)?\z')
if (-not $pnpm.Success) {
    throw "packageManager inesperado no package.json: $($package.packageManager)"
}
$packageManager = $pnpm.Groups[1].Value

$nvm = if ($env:NVM_HOME) { $env:NVM_HOME } else { [Environment]::GetEnvironmentVariable('NVM_HOME', 'User') }
$nodeDir = if ($nvm) { Join-Path $nvm "v$node" }
if (-not $nodeDir -or -not (Test-Path (Join-Path $nodeDir 'node.exe'))) {
    Write-Error "Falta o Node $node. Correr: nvm install $node (não muda a versão ativa)."
}

# A compilação da app desktop instala as dependências do pacote com o pnpm do PATH. Fica no
# Node que este script usa, na versão do packageManager, sem tocar na versão ativa do nvm.
$pnpmVersion = $packageManager.Substring('pnpm@'.Length)
$pnpmCmd = Join-Path $nodeDir 'pnpm.cmd'
$installedPnpm = if (Test-Path $pnpmCmd) { (& $pnpmCmd --version 2>$null | Select-Object -First 1) }
if ($installedPnpm -ne $pnpmVersion) {
    & (Join-Path $nodeDir 'npm.cmd') install -g --no-fund --no-audit $packageManager
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

$bin = Join-Path $root 'node_modules\.bin'
$env:PATH = "$nodeDir;$bin;$env:PATH"
Set-Location $root

if (-not (Test-Path (Join-Path $bin 'vp.cmd'))) {
    & (Join-Path $nodeDir 'npx.cmd') -y $packageManager install
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

& (Join-Path $bin 'vp.cmd') @args
exit $LASTEXITCODE
