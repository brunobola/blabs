# Corre o `vp` deste repositório com a versão de Node que o package.json pede,
# sem alterar o PATH nem a versão ativa do nvm. Exemplo: pwsh fork/vp.ps1 run dev
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$package = Get-Content -Raw (Join-Path $root 'package.json') | ConvertFrom-Json
$node = $package.engines.node

# Estes valores mudam com as sincronizações e vão parar a caminhos e à linha de comandos.
if ($node -notmatch '\A[0-9]+\.[0-9]+\.[0-9]+\z') {
    Write-Error "Versão de Node inesperada no package.json: $node"
}
if ($package.packageManager -notmatch '\A(pnpm@[0-9]+\.[0-9]+\.[0-9]+)(\+[A-Za-z0-9.]+)?\z') {
    Write-Error "packageManager inesperado no package.json: $($package.packageManager)"
}
$packageManager = $Matches[1]

$nvm = if ($env:NVM_HOME) { $env:NVM_HOME } else { [Environment]::GetEnvironmentVariable('NVM_HOME', 'User') }
$nodeDir = if ($nvm) { Join-Path $nvm "v$node" }
if (-not $nodeDir -or -not (Test-Path (Join-Path $nodeDir 'node.exe'))) {
    Write-Error "Falta o Node $node. Correr: nvm install $node (não muda a versão ativa)."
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
