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

## Build privada (T3 Code Labs)

A "T3 Code Labs" é a app desktop deste fork, instalada ao lado da app oficial sem colidir com ela.

- **Um servidor, duas apps.** O servidor da app oficial continua dono de `~/.t3/userdata`. A Labs
  arranca com o "Local environment" desligado e liga-se a esse servidor como ambiente remoto, por
  isso as threads são as mesmas nas duas, em direto. O t3sm continua a usar `~/.t3`.
- **Limitação:** a Labs só tem servidor enquanto a app oficial estiver aberta.
- **Identidade própria:** pasta `%LOCALAPPDATA%\Programs\t3code-labs`, perfil `%APPDATA%\t3code-labs`,
  T3 home `~/.t3-labs`, appId e AUMID `com.t3codelabs.desktop`. Não instala o comando `t3` e não
  regista `t3code://` no Windows: os links continuam a abrir a app oficial. Mantém a origem interna
  `t3code://app`, a única que o servidor oficial aceita além da de desenvolvimento.
- **Sem atualizações automáticas por feed.** Atualizar é correr `fork/release.ps1` (`-Sync` junta
  primeiro o original). Sem `-Sync` compila o `main` atual.
- **Código:** a variante liga-se com `T3CODE_DESKTOP_FLAVOR=labs` na compilação, que fica gravado no
  `package.json` da app. Está em `apps/desktop/src/app/DesktopFlavor.ts` e em poucas linhas de
  `main.ts`, `DesktopEnvironment.ts`, `DesktopConfig.ts`, `DesktopUserData.ts` e
  `scripts/build-desktop-artifact.ts`. Sem a variável, tudo se comporta como no original.

Primeira vez, depois de instalar:

1. Na app oficial: **Settings → Sharing & access → Authorized clients → Create link**.
2. Na Labs: **Add environment** e colar o link ou o código.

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
