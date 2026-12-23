# Fork pessoal do T3 Code

Este repositório é o fork público do Blabs (`brunobola/blabs`), que continua o privado `brunobola/t3codelabs`. O código base é o do T3 Code.
Não confundir com o repositório do tema BolaLabs (`brunobola-portfolio/bolalabs-theme`), que é outro projeto.

## Remotes

| Remote     | Repositório                  | Uso                                                      |
| ---------- | ---------------------------- | -------------------------------------------------------- |
| `origin`   | este repositório (ver acima) | Personalização. `main` = original + alterações próprias. |
| `upstream` | `pingdotgg/t3code`           | Original. Só leitura: o push está desligado.             |
| `fork`     | `brunobola/t3code` (público) | Só para ramos de PR ao original.                         |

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
git config merge.blabs-ours.driver true
echo "apps/*/src/i18n/translations/*.json merge=blabs-i18n" >> .git/info/attributes
echo ".github/SECURITY.md merge=blabs-ours" >> .git/info/attributes
echo ".github/ISSUE_TEMPLATE/config.yml merge=blabs-ours" >> .git/info/attributes
echo ".github/pull_request_template.md merge=blabs-ours" >> .git/info/attributes
```

O `blabs-ours` mantém sempre a versão do fork da política de segurança, dos contactos das issues e do
modelo de PR, que mandam os relatos e os PRs do Blabs para este repositório e não para o original.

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
  original; sem `-Sync` compila o `main` atual). `updateRepository` em `fork/blabs.config.json` é
  onde o `-Publish` cria as releases. Só com `"allowUnsignedUpdates": true` a build também lê as
  atualizações dessas releases (variável `BLABS_UPDATE_REPOSITORY`, em
  `scripts/lib/desktop-flavor.ts`); sem isso, quem usa transfere as versões novas à mão. Nunca lê o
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
- **Ícones dos menus nativos (Windows):** os menus que o processo principal monta (o de edição de
  texto e o menu da aplicação que o Alt abre) recebem ícones em `apps/desktop/src/fork/`. Os PNG
  saem de `NATIVE_MENU_ICONS`: depois de o mudar, correr `node fork/brand/generate-menu-icons.mjs`
  (com o Node do projeto) e fazer commit do `nativeMenuIconImages.generated.ts`.

- **Branches por acabar:** antes de concluir ou arquivar uma thread, o Blabs avisa se a branch tem
  ficheiros por commitar, commits por enviar ou se falta o PR (`apps/web/src/fork/unfinishedWork.ts`,
  definição em Settings → General → Confirmations). Corre só no cliente, com RPCs que o servidor
  oficial já tem, e só lê o Git nesse momento. Não pôr esta informação nas linhas da barra lateral:
  obrigaria a um estado Git completo por thread. O `refsRevision` do estado só existe enquanto o
  servidor vigia o ramo, por isso não serve para saber se o remoto foi lido.

Primeira vez, depois de instalar: no ecrã inicial do Blabs, **Connect to T3 Code on this PC** (ou
**Open T3 Code**, se a app oficial estiver fechada). O Blabs corre `t3 auth pairing create` da app
oficial contra `~/.t3` (validade 5 min, etiqueta "Blabs on this PC") e usa o fluxo normal de
emparelhamento. Código em `apps/desktop/src/fork/OfficialApp.ts` e `apps/web/src/fork/`.

À mão, se isso falhar: na app oficial, **Settings → Sharing & access → Authorized clients → Create
link**; no Blabs, **Add environment** e colar o link ou o código.

## Publicar

Só quando o utilizador pedir. O repositório privado (`origin`) não muda: nunca fazer force push nele.

1. Ver o que falta: `pwsh -NoProfile -File fork/prepublish-check.ps1`. Os e-mails pessoais e o
   `OWNER/REPO` dos READMEs ficam a cargo do passo seguinte; o resto tem de ser resolvido aqui.
2. Preparar sem publicar: `pwsh -NoProfile -File fork/publish.ps1 -Repository <owner>/<repo>`.
   Clona para uma pasta ao lado (`../<repo>`), troca os e-mails pessoais pelo noreply do GitHub,
   tira caminhos locais do histórico, aponta o Blabs e os READMEs para o repositório e corre a
   verificação. Os commits do original ficam com os mesmos SHAs (o script confirma), por isso os
   merges seguintes continuam limpos. Ver o resultado e apagar a pasta.
3. Publicar: o mesmo comando com `-Create`. Cria o repositório público, desliga as Actions antes do
   primeiro push, envia o `main` e repete a verificação. `-AllowUnsignedUpdates` liga as
   atualizações automáticas sem assinatura de código (ver "Atualizações" acima).
4. A partir daí a pasta de trabalho é o clone novo: os SHAs do fork mudaram. Lá,
   `pwsh -NoProfile -File fork/release.ps1 -Publish` cria a release `v<versão>` com o instalador, o
   `.blockmap`, o `latest.yml` e as notas tiradas do `git log` desde a release anterior. O
   repositório privado fica como arquivo.

## Contribuições para o Blabs

Os PRs são bem-vindos (correções, funcionalidades, temas, traduções, versões para outros sistemas).
As regras estão em `.github/CONTRIBUTING.md`, que o GitHub mostra em vez do `CONTRIBUTING.md` da raiz
(esse é do original e continua igual). Baseadas nas do R3 Code (`rohit3a/t3code`), ajustadas ao Blabs.

## Contribuir para o original

- Só correções de erros (o `brunobola` não está em `.github/VOUCHED.td`). Funcionalidades só se um
  maintainer pedir o PR.
- Ideias vão para discussões Ideas, uma vez e com evidência nova. Não repetir comentários
  (as regras banem "repeated pings").
- O Blabs pode mencionar o T3 Code só de forma factual ("An unofficial fork of T3 Code"), sem logótipos.

## Proteção do `main`

Um ruleset ("Protect main") impede apagar o `main` e fazer force push nele, também ao dono. Os merges
do original e os pushes normais continuam a funcionar. Os PRs entram por merge ou squash; o rebase
está desligado para não reescrever commits do original.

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
