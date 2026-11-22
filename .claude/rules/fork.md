# Fork pessoal do T3 Code

Este repositório é o fork pessoal e privado (`brunobola/t3codelabs`). O código base é o do T3 Code.

## Remotes

| Remote     | Repositório                      | Uso                                                      |
| ---------- | -------------------------------- | -------------------------------------------------------- |
| `origin`   | `brunobola/t3codelabs` (privado) | Personalização. `main` = original + alterações próprias. |
| `upstream` | `pingdotgg/t3code`               | Original. Só leitura: o push está desligado.             |
| `fork`     | `brunobola/t3code` (público)     | Só para ramos de PR ao original.                         |

## Atualizar a partir do original

```sh
git fetch upstream
git switch main
git merge upstream/main
npx -y pnpm@12.14.0 install
vp run check:changed upstream/main
git push origin main
```

Usar merge, nunca rebase nem force push em `main`.

## Personalização

- Trabalhar em `custom/<tema>` a partir de `main`.
- Preferir ficheiros novos a editar ficheiros do original: menos conflitos em cada atualização.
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

O projeto pede Node 26.13.1. Está instalado no nvm, sem substituir a versão ativa. O `vp` global não está
instalado: usar o do projeto, na mesma linha de comando (Git Bash):

```sh
export PATH="/d/Dev Apps/nvm/v26.13.1:$PWD/node_modules/.bin:$PATH"
npx -y pnpm@12.14.0 install
```

No emulador Android, usar uma porta fora de 5531–5630 (o Windows reserva esse intervalo), por exemplo 5680.
