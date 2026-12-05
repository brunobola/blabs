<p align="center"><img src="../assets/fork/blabs-icon.svg" width="96" height="96" alt="Ícone do Blabs"></p>

<h1 align="center">Blabs</h1>

<p align="center"><strong>Agent studio by BolaLabs</strong></p>

<p align="center">
  <a href="https://github.com/brunobola/blabs/releases/latest"><strong>Transferir para Windows</strong></a> ·
  <a href="#como-funciona">Como funciona</a> ·
  <a href="#compilar-a-partir-do-código">Compilar a partir do código</a> ·
  <a href="./README.md">English</a>
</p>

> [!IMPORTANT]
> **O Blabs é um fork não oficial do T3 Code.** Não tem ligação à T3 Tools, Inc., nem é aprovado ou
> mantido por ela. "T3 Code" é uma marca da T3 Tools, Inc. e aparece aqui só para dizer de onde vem o
> código. A app oficial está em [t3.codes](https://t3.codes).

O Blabs é uma app desktop para Windows para agentes de programação, assente no
[T3 Code](https://github.com/pingdotgg/t3code), de código aberto. Corre ao lado da app oficial do
T3 Code, no mesmo servidor, por isso as duas mostram as mesmas threads, em direto. **Precisa da app
oficial do T3 Code instalada e aberta.**

<p align="center"><img src="media/blabs.png" width="900" alt="O Blabs com um projeto aberto. A barra de estado, em baixo, mostra o computador ligado, um agente a trabalhar e o uso que resta no Codex e no Claude."></p>

## Funcionalidades

- **Barra de estado.** Uma barra fina no fundo da janela mostra:
  - se o computador está ligado;
  - quantos agentes estão a trabalhar e quantas threads estão à sua espera (um clique abre uma);
  - o uso que resta nos fornecedores que indicam limites, como o Claude e o Codex;
  - um aviso quando a máquina está sobrecarregada.

  Usa o que a app já recebe, sem pedidos extra. Clique com o botão direito para esconder itens, ou
  desligue-a em **Settings → Labs**.

- **Temas BolaLabs.** Temas escuro e claro incluídos, pensados para sessões longas, e uma variante só
  de cores. Cada cartão de tema tem um menu de botão direito com as suas ações. Os temas instalados
  com `t3 theme set` também se podem remover: o Blabs envia o ficheiro para a Reciclagem, de onde se
  pode recuperar.
- **Menus à escolha.** Menus nativos, com ícones em todos os menus de botão direito, ou menus dentro
  da app que seguem o tema.
- **Página de importação do histórico.** As definições têm uma página que usa o
  [t3sm](https://www.npmjs.com/package/t3code-session-manager), uma ferramenta à parte que se instala
  com o npm, para trazer sessões antigas do Claude Code, Codex, Pi e OpenCode para as threads.
- **Ligação num clique.** Liga o Blabs à app do T3 Code no mesmo computador num só passo.
- **Identidade própria.** Nome, ícone, pasta de instalação e pasta de dados próprios, para não colidir
  com a app oficial.
- **Perto do T3 Code.** Cada versão junta o ramo `main` mais recente do T3 Code, o código de onde saem
  as builds nightly do T3 Code.

## Como funciona

Um servidor, duas apps.

1. A app oficial do T3 Code corre o servidor. É dona das threads, das definições e das sessões dos
   agentes.
2. O Blabs arranca sem servidor próprio e liga-se a esse servidor como ambiente remoto.
3. As duas apps leem e escrevem as mesmas threads, por isso uma alteração numa aparece logo na outra.

O Blabs tem pasta de instalação, perfil e ID de app próprios. Não substitui o T3 Code, não instala o
comando `t3` e não fica com os links `t3code://`.

**Limitação:** se fechar o T3 Code, o Blabs fica sem servidor até o voltar a abrir.

## Instalar

1. Instale e abra a app oficial do [T3 Code](https://t3.codes/download).
2. Transfira o `Blabs-<versão>-x64.exe` mais recente em
   [Releases](https://github.com/brunobola/blabs/releases/latest) e execute-o.
3. O instalador ainda não tem assinatura de código, por isso o Windows SmartScreen pode avisar.
   Escolha **Mais informações** e depois **Executar mesmo assim**.
4. Abra o Blabs e escolha **Connect to T3 Code on this PC**.

Para ligar à mão, abra o T3 Code e vá a **Settings → Sharing & access → Authorized clients → Create
link**. Depois, no Blabs, escolha **Add environment** e cole o link ou o código.

## Atualizar

Transfira cada versão nova em [Releases](https://github.com/brunobola/blabs/releases/latest) e instale-a
por cima da anterior. As definições e a ligação ficam. O Blabs nunca lê o feed de atualizações do
T3 Code, por isso as duas apps atualizam-se cada uma por si.

As atualizações dentro da app ficam desligadas enquanto o instalador não tiver assinatura: sem ela,
quem conseguisse publicar releases aqui podia instalar código em todas as máquinas.

## Segurança

Depois de ligado, o Blabs tem o mesmo acesso ao servidor do T3 Code que a app oficial: lê as threads e
arranca agentes. Pode tirar esse acesso quando quiser no T3 Code, em
**Settings → Sharing & access → Authorized clients**. A página de importação do histórico corre o
t3sm no seu computador.

## Desinstalar

1. Desinstale o **Blabs** em **Definições → Aplicações → Aplicações instaladas** do Windows.
2. No T3 Code, remova "Blabs on this PC" em **Settings → Sharing & access → Authorized clients**.
3. Opcional: apague `%APPDATA%\blabs` e `%USERPROFILE%\.blabs`. As threads não estão lá: ficam no
   T3 Code.

## Compilar a partir do código

É preciso Windows, Git, PowerShell 7, [nvm para Windows](https://github.com/coreybutler/nvm-windows)
e Rust ou a app oficial do T3 Code instalada (a compilação reutiliza o monitor de recursos dela).

```powershell
git clone https://github.com/brunobola/blabs.git blabs
cd blabs
nvm install <a versão em package.json "engines.node">
pwsh -NoProfile -File fork/vp.ps1 i
pwsh -NoProfile -File fork/release.ps1 -NoInstall
```

O instalador fica em `release/blabs`. Sem `-NoInstall` também o instala, e com `-Sync` junta primeiro
o T3 Code mais recente. O [guia de desenvolvimento](../docs/operations/00_development.md) explica o
resto das ferramentas.

## Contribuir

Os pull requests são bem-vindos, incluindo funcionalidades, temas, traduções e versões para macOS ou
Linux. Abra-os aqui, contra o `main`, nunca no T3 Code. O
[guia de contribuição](./CONTRIBUTING.md) (em inglês) tem os passos para compilar, as verificações e
o que se espera de um bom PR.

- **Erros só do Blabs** (barra de estado, temas, menus, importação do histórico, ligação, o
  instalador) vão para as issues deste repositório. Ideias e perguntas vão para as
  [Discussions](https://github.com/brunobola/blabs/discussions). Indique a versão do Blabs e a versão do T3 Code a
  que se liga.
- **Erros que também acontecem no T3 Code** são do T3 Code. Reporte-os em
  [pingdotgg/t3code](https://github.com/pingdotgg/t3code/issues) e siga as
  [regras de contribuição](../CONTRIBUTING.md). Por favor, não reporte lá erros do Blabs.

## Porquê "Blabs"

Vem de BolaLabs, e a bola do ícone é essa bola. E sim, em inglês _to blab_ é falar pelos cotovelos,
o que descreve bem uma janela cheia de agentes de programação. A barra de estado existe para saber
qual deles está a falar consigo.

## Créditos

O Blabs existe porque a equipa T3 desenvolve o [T3 Code](https://t3.codes) às claras e publica o código
com licença MIT. Quase tudo o que se usa no Blabs é trabalho dela: os agentes, as threads, as
worktrees, o acesso remoto e a rapidez. Obrigado. Se só quer o T3 Code, use a app oficial.

O tema BolaLabs nasceu do [T3 Clawd](https://github.com/rohit3a/t3-clawd), de rohit3a (MIT).

## Licença

O código está sob a [licença MIT](../LICENSE). O aviso de copyright da T3 Tools, Inc. mantém-se, como
a licença exige. As alterações da BolaLabs também têm licença MIT. O [NOTICE.md](../NOTICE.md) diz o
que vem do T3 Code, o que vem do T3 Clawd e o que pertence à BolaLabs.

A licença MIT não cobre marcas. O nome, os logótipos e os ícones do T3 Code são da T3 Tools, Inc. e
não fazem parte da marca do Blabs. Ver [TRADEMARK.md](../TRADEMARK.md).
