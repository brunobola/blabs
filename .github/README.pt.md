<!-- Logótipo do Blabs (só arte da BolaLabs, nunca um logótipo T3), centrado, cerca de 96 px. -->

<h1 align="center">Blabs</h1>

<p align="center"><strong>Agent studio by BolaLabs</strong></p>

<p align="center">
  <a href="https://github.com/OWNER/REPO/releases/latest"><strong>Transferir para Windows</strong></a> ·
  <a href="#como-funciona">Como funciona</a> ·
  <a href="#compilar-a-partir-do-código">Compilar</a> ·
  <a href="./README.md">English</a>
</p>

> [!IMPORTANT]
> **O Blabs é um fork não oficial do T3 Code.** Não tem ligação à T3 Tools, Inc., nem é aprovado ou
> mantido por ela. "T3 Code" é uma marca da T3 Tools, Inc. e aparece aqui só para dizer de onde vem o
> código. A app oficial está em [t3.codes](https://t3.codes).

<!-- Captura principal: o Blabs e a app oficial do T3 Code lado a lado, com a mesma thread. -->

O Blabs é um estúdio desktop para agentes de programação. Assenta no
[T3 Code](https://github.com/pingdotgg/t3code), de código aberto, e junta o visual, os menus e as
ferramentas de histórico da BolaLabs. Instala-se ao lado da app oficial do T3 Code e mostra as mesmas
threads, em direto.

## Créditos

O Blabs existe porque a equipa T3 desenvolve o [T3 Code](https://t3.codes) às claras e publica o código
com licença MIT. Quase tudo o que se usa no Blabs é trabalho dela: os agentes, as threads, as worktrees,
o acesso remoto e a rapidez. Obrigado.

Se só quer o T3 Code, use a app oficial. O Blabs é para quem quer o T3 Code com os extras abaixo.

## Funcionalidades

- **Temas BolaLabs.** Temas escuro e claro incluídos, pensados para sessões longas.
- **Menus à escolha.** Menus nativos, agora com ícones, ou menus dentro da app que seguem o tema.
- **Todo o histórico.** Importa sessões antigas do Claude Code, Codex, Pi e OpenCode com o
  t3code-session-manager, para lá da janela de 30 dias do T3 Code.
  <!-- Ligação para o repositório público do t3code-session-manager. -->
- **Lado a lado com o T3 Code.** O Blabs usa o servidor da app oficial, por isso as duas apps mostram as
  mesmas threads ao mesmo tempo.
- **Ligação num clique.** Emparelha o Blabs com a app do T3 Code no mesmo computador num só passo.
- **Perto do T3 Code.** Cada versão junta o ramo `main` mais recente do T3 Code, o código de onde saem
  as versões nightly do T3 Code.

<!-- Vídeo curto: mudar de tema e de estilo de menu, depois importar o histórico. -->

## Como funciona

Um servidor, duas apps.

1. A app oficial do T3 Code corre o servidor. É ela que guarda as threads, as definições e as sessões
   dos agentes.
2. O Blabs arranca sem servidor próprio e liga-se a esse servidor como ambiente remoto.
3. As duas apps leem e escrevem as mesmas threads, por isso uma alteração numa aparece logo na outra.

O Blabs tem pasta de instalação, perfil e ID de app próprios. Não substitui o T3 Code, não instala o
comando `t3` e não fica com os links `t3code://`.

**Limitação:** o Blabs precisa da app oficial do T3 Code aberta. Se fechar o T3 Code, o Blabs fica sem
servidor até a voltar a abrir.

<!-- Diagrama: app T3 Code (servidor) <- Blabs (cliente), ambas com a mesma lista de threads. -->

## Instalar

Por agora, o Blabs é só para Windows.

1. Instale e abra a app oficial do [T3 Code](https://t3.codes/download).
2. Transfira o `Blabs-<versão>-x64.exe` mais recente em
   [Releases](https://github.com/OWNER/REPO/releases/latest) e execute-o.
3. O instalador ainda não tem assinatura de código, por isso o Windows SmartScreen pode avisar.
   Escolha **Mais informações** e depois **Executar mesmo assim**.
4. Abra o Blabs e ligue-o ao T3 Code.

Para ligar à mão, abra o T3 Code e vá a **Settings → Sharing & access → Authorized clients →
Create link**. Depois, no Blabs, escolha **Add environment** e cole o link ou o código.

## Atualizar

O Blabs consulta as releases deste repositório e propõe cada versão nova dentro da app, como a app
oficial faz. Nunca lê o feed de atualizações do T3 Code, por isso cada app atualiza-se por si.

Antes de instalar, cada atualização é comparada com o hash SHA-512 do `latest.yml` da release. Como o
instalador não é assinado, ainda não há verificação da assinatura do editor.

## Compilar a partir do código

Precisa de Windows, Git, PowerShell 7, [nvm para Windows](https://github.com/coreybutler/nvm-windows) e
de Rust ou da app oficial do T3 Code instalada (a compilação reaproveita o monitor de recursos dela).

```powershell
git clone https://github.com/OWNER/REPO.git blabs
cd blabs
nvm install <a versão em "engines.node" do package.json>
pwsh -NoProfile -File fork/vp.ps1 i
pwsh -NoProfile -File fork/release.ps1 -NoInstall
```

O instalador fica em `release/blabs`. Sem `-NoInstall` também o instala, e com `-Sync` junta primeiro
o T3 Code mais recente. O [guia de desenvolvimento](../docs/operations/00_development.md) (em inglês)
explica o resto das ferramentas.

## Contribuir

- **Erros que também acontecem no T3 Code** são do T3 Code. Reporte-os em
  [pingdotgg/t3code](https://github.com/pingdotgg/t3code/issues) e siga as
  [regras de contribuição](../CONTRIBUTING.md) de lá. Não reporte lá erros do Blabs.
- **Erros e ideias só do Blabs** (temas, menus, importação de histórico, ligação, instalador) vão para
  as issues deste repositório.

Indique a versão do Blabs e a versão do T3 Code a que se liga.

## Licença

O código está sob a [licença MIT](../LICENSE). O aviso de copyright da T3 Tools, Inc. mantém-se, como a
licença exige. As alterações da BolaLabs também têm licença MIT. O [NOTICE.md](../NOTICE.md) diz o que
vem do T3 Code e o que é da BolaLabs.

A licença MIT não abrange marcas. O nome, os logótipos e os ícones do T3 Code são da T3 Tools, Inc. e
não fazem parte da marca do Blabs. Ver [TRADEMARK.md](../TRADEMARK.md).
