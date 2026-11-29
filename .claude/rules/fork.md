# Fork pessoal do T3 Code

Este repositório é o fork pessoal e privado (`brunobola/t3codelabs`). O código base é o do T3 Code.
A pasta de trabalho é `..\t3codelabs`. Não confundir com `..\t3-code-labs`,
que é o projeto do tema.

## Remotes

| Remote     | Repositório                      | Uso                                                      |
| ---------- | -------------------------------- | -------------------------------------------------------- |
| `origin`   | `brunobola/t3codelabs` (privado) | Personalização. `main` = original + alterações próprias. |
| `upstream` | `pingdotgg/t3code`               | Original. Só leitura: o push está desligado.             |
| `fork`     | `brunobola/t3code` (público)     | Só para ramos de PR ao original.                         |

## Atualizar a partir do original

Só quando o utilizador pedir. Ver primeiro o que entra e se há conflitos, sem mexer em nada:

```sh
git fetch upstream
git log --oneline main..upstream/main
git merge-tree --write-tree main upstream/main
```

Depois:

```sh
git switch main
git merge upstream/main
pwsh -NoProfile -File fork/vp.ps1 i
pwsh -NoProfile -File fork/vp.ps1 run check:changed upstream/main
git push origin main
```

Usar merge, nunca rebase nem force push em `main`. Em conflito, manter a personalização e explicar o que
mudou no original.

As traduções (`apps/*/src/i18n/translations/*.json`) juntam-se sozinhas com `fork/i18n-merge.mjs`, um
merge driver local. O `fork/release.ps1 -Sync` configura-o; à mão, uma vez por clone:

```sh
git config merge.blabs-i18n.driver "node fork/i18n-merge.mjs %O %A %B"
echo "apps/*/src/i18n/translations/*.json merge=blabs-i18n" >> .git/info/attributes
```

Sem esta configuração, o `git merge-tree` e o `git merge` mostram esses ficheiros como conflito. Depois
do merge, `pwsh -NoProfile -File fork/vp.ps1 run i18n:check` confirma o resultado.

## Personalização

- Trabalhar em `custom/<tema>` a partir de `main`.
- Preferir ficheiros novos a editar ficheiros do original: menos conflitos em cada atualização. O que for só
  do fork e não for código da app fica em `fork/`.
- Ver só o que é próprio: `git diff upstream/main...main`.

## Correções para o original

- Criar o ramo a partir de `upstream/main`, nunca de `main`: `git switch -c fix/<tema> --no-track upstream/main`.
- Confirmar que nada pessoal segue: `git diff --stat upstream/main`.
- `git push -u fork HEAD` e abrir o PR para `pingdotgg/t3code`, só quando o utilizador pedir.
- Seguir o `CONTRIBUTING.md`: só erros, um problema por PR, máximo de 3 abertos.

## Blabs (a app deste fork)

O **Blabs** é a app desktop deste fork: "Agent studio by BolaLabs", um fork não oficial do T3 Code.
Tem nome e ícone próprios porque o `TRADEMARK.md` do original não deixa um fork usar o nome, o
logótipo nem os ícones do T3 Code. Instala-se ao lado da app oficial sem colidir com ela.

- **Um servidor, duas apps.** O servidor da app oficial continua dono de `~/.t3/userdata`. O Blabs
  arranca com o "Local environment" desligado e liga-se a esse servidor como ambiente remoto, por
  isso as threads são as mesmas nas duas, em direto. O t3sm continua a usar `~/.t3`.
- **Limitação:** o Blabs só tem servidor enquanto a app oficial estiver aberta.
- **Identidade própria:** pasta `%LOCALAPPDATA%\Programs\blabs`, perfil `%APPDATA%\blabs`, T3 home
  `~/.blabs`, appId e AUMID `com.bolalabs.blabs`. Não instala o comando `t3` e não regista
  `t3code://` no Windows: os links continuam a abrir a app oficial. Mantém a origem interna
  `t3code://app`, a única que o servidor oficial aceita além da de desenvolvimento.
- **Texto da interface:** o que fala da app que se está a usar diz "Blabs". O que descreve o servidor,
  o T3 Connect ou o `t3.codes` continua a dizer "T3 Code", porque é verdade: são do original.
- **Atualizações.** Compilar e instalar é correr `fork/release.ps1` (`-Sync` junta primeiro o
  original; sem `-Sync` compila o `main` atual). Com `updateRepository` em `fork/blabs.config.json`,
  a build lê as atualizações das releases desse repositório público (variável
  `BLABS_UPDATE_REPOSITORY`, em `scripts/lib/desktop-flavor.ts`). Vazio, não há feed. Nunca lê o
  feed da app oficial.
- **Código:** a variante liga-se com `T3CODE_DESKTOP_FLAVOR=blabs` na compilação, que fica gravado no
  `package.json` da app. O nome e a identidade estão em `apps/desktop/src/app/DesktopFlavor.ts` e
  `scripts/lib/desktop-flavor.ts` (um teste garante que coincidem). Sem a variável, tudo se comporta
  como no original.
- **Ícone e marca:** o ícone nasce de `assets/fork/blabs-icon.svg`. Depois de o mudar, correr
  `node fork/brand/generate-icons.mjs` (com o Node do projeto) e fazer commit dos ficheiros gerados.
  A compilação com a variante usa-os em vez dos oficiais (`scripts/lib/fork-brand-assets.ts`). Na
  interface, o código próprio está em `apps/web/src/fork/`: `isBlabsDesktop` troca a marca T3 pela
  do Blabs, mostra o aviso de fork não oficial em Settings → About e na página Welcome, e esconde o
  pedido de estrela no GitHub.

Primeira vez, depois de instalar: no ecrã inicial do Blabs, **Connect to T3 Code on this PC** (ou
**Open T3 Code**, se a app oficial estiver fechada). O Blabs corre `t3 auth pairing create` da app
oficial contra `~/.t3` (validade 5 min, etiqueta "Blabs on this PC") e usa o fluxo normal de
emparelhamento. Código em `apps/desktop/src/fork/OfficialApp.ts` e `apps/web/src/fork/`.

À mão, se isso falhar: na app oficial, **Settings → Sharing & access → Authorized clients → Create
link**; no Blabs, **Add environment** e colar o link ou o código.

## Publicar

Só quando o utilizador pedir. O repositório privado (`origin`) não muda: nunca fazer force push nele.

1. Correr `pwsh -NoProfile -File fork/prepublish-check.ps1` e resolver os bloqueios.
2. Se aparecerem e-mails pessoais, reescrever num clone novo, fora desta pasta, e enviar só para o
   repositório novo:

   ```sh
   git clone --no-local <pasta-deste-repo> ../blabs-public
   cd ../blabs-public
   git filter-repo --mailmap ../mailmap.txt
   git remote add public https://github.com/<owner>/<repo>.git
   git push public main
   ```

   O `mailmap.txt` fica fora do repositório, uma linha por e-mail:
   `Nome <id+login@users.noreply.github.com> <email-pessoal>`. A reescrita muda os SHAs a partir do
   primeiro commit reescrito, por isso a partir daí as releases saem de um clone do repositório
   público (com o remote `upstream` acrescentado), não deste.
   O `fork/prepublish-check.ps1` também bloqueia caminhos locais: este ficheiro tem o caminho da
   pasta de trabalho, por isso tirá-lo ou generalizá-lo antes de publicar.

3. Desligar as Actions no repositório novo:
   `gh api -X PUT repos/<owner>/<repo>/actions/permissions -F enabled=false`.
4. Pôr `"updateRepository": "<owner>/<repo>"` em `fork/blabs.config.json`, trocar `OWNER/REPO` em
   `.github/README.md` e `.github/README.pt.md`, e gravar o commit.
5. `pwsh -NoProfile -File fork/release.ps1 -Sync -Publish`. Cria a release `v<versão>` com o
   instalador, o `.blockmap` e o `latest.yml`, e as notas tiradas do `git log` desde a release
   anterior. O commit tem de estar no `main` do repositório público.

## Contribuir para o original

- Só correções de erros (o `brunobola` não está em `.github/VOUCHED.td`). Funcionalidades só se um
  maintainer pedir o PR.
- Ideias vão para discussões Ideas, uma vez e com evidência nova. Não repetir comentários
  (as regras banem "repeated pings").
- O Blabs pode mencionar o T3 Code só de forma factual ("An unofficial fork of T3 Code"), sem logótipos.

## GitHub Actions

Estão desligadas neste repositório. O original tem workflows agendados (um a cada 30 minutos) que
gastariam os minutos da conta e pedem segredos que aqui não existem. Não ligar sem o utilizador pedir.

## Ferramentas nesta máquina

O projeto pede uma versão exata de Node (`engines` no `package.json`). Está instalada no nvm, sem substituir
a versão ativa. O `vp` global não está instalado: usar `fork/vp.ps1`, que escolhe o Node certo e instala as
dependências se faltarem.

```sh
pwsh -NoProfile -File fork/vp.ps1 run dev --home-dir .t3
pwsh -NoProfile -File fork/vp.ps1 test run <ficheiros>
```

- Passar sempre `--home-dir .t3`: este repositório é um clone, não uma worktree, e sem isso o servidor de
  desenvolvimento pode usar uma pasta de dados partilhada. A `.t3` está no `.gitignore`.
- Quando o original subir a versão de Node: `nvm install <versão>`, sem `nvm use`.
- O `node_modules` tem ligações absolutas. Se a pasta mudar de sítio, reinstalar em vez de copiar.

No emulador Android, usar uma porta fora de 5531–5630 (o Windows reserva esse intervalo), por exemplo 5680.
