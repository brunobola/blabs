# Prepara (e, com -Create, publica) o repositório público do Blabs a partir deste clone privado.
#
#   pwsh -NoProfile -File fork/publish.ps1 -Repository <owner>/<repo>            # só prepara e verifica
#   pwsh -NoProfile -File fork/publish.ps1 -Repository <owner>/<repo> -Create    # cria e envia
#
# Nunca mexe neste clone nem no origin privado. Trabalha num clone novo (por omissão ..\blabs), troca
# os e-mails pessoais pelo noreply do GitHub, aponta o Blabs para o repositório e corre a verificação.
# Esse clone passa a ser a pasta de trabalho: os SHAs mudam, por isso as releases saem de lá.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^[\w.-]+/[\w.-]+$')][string]$Repository,
    [string]$Destination,
    [switch]$Create,
    [switch]$AllowUnsignedUpdates,
    [string]$Description = 'Blabs: an unofficial fork of T3 Code with a status bar for agents and usage, a built-in theme and native menus. Windows.'
)
$ErrorActionPreference = 'Stop'

$source = Split-Path -Parent $PSScriptRoot
if (-not $Destination) { $Destination = Join-Path (Split-Path -Parent $source) (($Repository -split '/')[1]) }
function Write-Step([string]$message) { Write-Host "`n== $message" -ForegroundColor Cyan }
function Invoke-Checked([string]$name, [scriptblock]$block) {
    & $block
    if ($LASTEXITCODE -ne 0) { throw "$name falhou (código $LASTEXITCODE)." }
}

Set-Location $source
if (git status --porcelain) { throw 'Este clone tem alterações por gravar. Grava-as ou guarda-as primeiro.' }
if ((git branch --show-current) -ne 'main') { throw 'Corre a partir do main.' }
$filterRepo = { git filter-repo @args }
if (-not (Get-Command git-filter-repo -ErrorAction SilentlyContinue)) {
    python -m git_filter_repo --version *> $null
    if ($LASTEXITCODE -ne 0) { throw 'Falta o git filter-repo: pip install git-filter-repo' }
    $filterRepo = { python -m git_filter_repo @args }
}
if (Test-Path $Destination) { throw "$Destination já existe. Apaga-o ou escolhe outro -Destination." }

Write-Step "A clonar para $Destination"
Invoke-Checked 'git clone' { git -c core.longpaths=true clone --config core.longpaths=true --quiet --no-local --single-branch --branch main $source $Destination }
Set-Location $Destination
git remote remove origin

# Os e-mails pessoais passam a ser o noreply do GitHub mais recente usado nos commits do fork.
Invoke-Checked 'git remote add upstream' { git remote add upstream https://github.com/pingdotgg/t3code.git }
git remote set-url --push upstream DISABLED
Invoke-Checked 'git fetch upstream' { git fetch --quiet upstream main }
$range = 'upstream/main..main'
$upstreamBase = (git merge-base main upstream/main).Trim()
$noreply = git log --format='%an <%ae>' $range | Where-Object { $_ -match '@users\.noreply\.github\.com>$' } | Select-Object -First 1
$personal = @(git log --format='%ae%n%ce' $range | Where-Object { $_ -and $_ -notmatch '@users\.noreply\.github\.com$' -and $_ -ne 'noreply@github.com' } | Sort-Object -Unique)
if ($personal.Count -gt 0) {
    if (-not $noreply) { throw 'Não encontrei um e-mail noreply nos commits do fork para usar na troca.' }
    # Reescrever um commit do original mudava-lhe o SHA e partia os merges seguintes.
    $upstreamEmails = @(git log upstream/main --format='%ae%n%ce' | Sort-Object -Unique)
    if (@($personal | Where-Object { $upstreamEmails -contains $_ }).Count -gt 0) {
        throw 'Um destes e-mails também está em commits do original. Não reescrevo: os merges ficavam partidos.'
    }
}
Write-Step "A limpar o histórico do fork ($($personal.Count) e-mail(s) pessoal(is), caminhos locais)"
$mailmap = New-TemporaryFile
$replacements = New-TemporaryFile
try {
    Set-Content -Path $mailmap -Value ($personal | ForEach-Object { "$noreply <$_>" })
    # Caminhos desta máquina que ficaram em commits antigos de scripts do fork.
    Set-Content -Path $replacements -Value 'regex:(?i)[A-Z]:\\Implementacoes\\==>..\\'
    Invoke-Checked 'git filter-repo' {
        # Só os commits do fork: os do original são assinados pelo GitHub, e reescrevê-los perdia a
        # assinatura e mudava-lhes o SHA.
        & $filterRepo --force --quiet --refs upstream/main..main --mailmap $mailmap --replace-text $replacements
    }
} finally { Remove-Item $mailmap, $replacements -Force }
# O clone não herda a configuração local: os commits daqui em diante também usam o noreply.
if ($noreply -match '^(.+) <(.+)>$') {
    git config user.name $Matches[1]
    git config user.email $Matches[2]
}
git merge-base --is-ancestor $upstreamBase main
if ($LASTEXITCODE -ne 0) { throw 'A limpeza mudou commits do original. Parei: apaga esta pasta e avisa.' }

Write-Step "A apontar o Blabs para $Repository"
$config = Join-Path $Destination 'fork\blabs.config.json'
$json = Get-Content -Raw $config | ConvertFrom-Json
$json.updateRepository = $Repository
$json.allowUnsignedUpdates = [bool]$AllowUnsignedUpdates
# ConvertTo-Json writes CRLF on Windows; the formatter wants LF.
Set-Content -Path $config -Value ((($json | ConvertTo-Json) -replace "`r`n", "`n") + "`n") -NoNewline
foreach ($readme in '.github\README.md', '.github\README.pt.md') {
    $path = Join-Path $Destination $readme
    (Get-Content -Raw $path).Replace('OWNER/REPO', $Repository) | Set-Content -Path $path -NoNewline
}
$blabsTs = Join-Path $Destination 'apps\web\src\fork\blabs.ts'
$content = Get-Content -Raw $blabsTs
$updated = $content -replace '(?m)^export const BLABS_REPOSITORY = "[^"]*";', "export const BLABS_REPOSITORY = `"$Repository`";"
if ($updated -eq $content -and $content -notmatch [regex]::Escape("`"$Repository`"")) { throw 'Não encontrei BLABS_REPOSITORY em apps/web/src/fork/blabs.ts.' }
Set-Content -Path $blabsTs -Value $updated -NoNewline
# As regras do repositório descrevem o origin: passa a ser o público.
$rules = Join-Path $Destination '.claude\rules\fork.md'
$private = 'brunobola/t3codelabs'
$text = Get-Content -Raw $rules
$text = $text.Replace("o fork pessoal e privado (``$private``)", "o fork público do Blabs (``$Repository``), que continua o privado ``$private``")
if ($text -notmatch [regex]::Escape("fork público do Blabs (``$Repository``)")) { throw 'Não consegui atualizar o origin em .claude/rules/fork.md.' }
Set-Content -Path $rules -Value $text -NoNewline
git add fork/blabs.config.json .github/README.md .github/README.pt.md apps/web/src/fork/blabs.ts .claude/rules/fork.md
Invoke-Checked 'git commit' { git commit --quiet -m "chore(fork): publish Blabs from $Repository" }

Invoke-Checked 'git remote add origin' { git remote add origin "https://github.com/$Repository.git" }
Invoke-Checked 'git remote add fork' { git remote add fork https://github.com/brunobola/t3code.git }
git config merge.blabs-i18n.driver 'node fork/i18n-merge.mjs %O %A %B'
git config merge.blabs-ours.driver true
Add-Content -Path (git rev-parse --git-path info/attributes) -Value @(
    'apps/*/src/i18n/translations/*.json merge=blabs-i18n',
    '.github/SECURITY.md merge=blabs-ours',
    '.github/ISSUE_TEMPLATE/config.yml merge=blabs-ours')

Write-Step 'A verificar se pode ficar público'
# Antes de o repositório existir, as Actions só dão aviso: um bloqueio aqui é real.
pwsh -NoProfile -File fork/prepublish-check.ps1
if ($LASTEXITCODE -ne 0) { throw "A verificação encontrou bloqueios. Nada foi criado. Corrige no clone privado, apaga $Destination e repete." }

if (-not $Create) {
    Write-Host "`nPreparado em $Destination. Nada foi criado nem enviado." -ForegroundColor Green
    Write-Host "Para publicar: pwsh -NoProfile -File fork/publish.ps1 -Repository $Repository -Create (a partir de $source, depois de apagar $Destination)"
    return
}
Write-Step "A criar $Repository (público)"
Invoke-Checked 'gh repo create' { gh repo create $Repository --public --description $Description --disable-wiki }
# Antes do primeiro push: os workflows do original não podem correr aqui.
Invoke-Checked 'desligar Actions' { gh api -X PUT "repos/$Repository/actions/permissions" -F enabled=false }
Invoke-Checked 'git push' { git push --quiet -u origin main }
# O SECURITY.md manda reportar por aqui, em privado.
gh api -X PUT "repos/$Repository/private-vulnerability-reporting" | Out-Null
gh repo edit $Repository --add-topic t3code --add-topic coding-agents --add-topic electron --add-topic windows --add-topic fork | Out-Null
pwsh -NoProfile -File fork/prepublish-check.ps1
if ($LASTEXITCODE -ne 0) { throw 'O repositório foi criado, mas a verificação final falhou. Ver acima.' }

Write-Host "`nPublicado: https://github.com/$Repository" -ForegroundColor Green
Write-Host "A partir de agora trabalha em $Destination. Primeira release:"
Write-Host "  cd $Destination; pwsh -NoProfile -File fork/release.ps1 -Publish"
