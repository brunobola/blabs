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
