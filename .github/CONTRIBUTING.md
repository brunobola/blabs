# Contributing to Blabs

Blabs is an unofficial fork of [T3 Code](https://github.com/pingdotgg/t3code) for Windows, with a
status bar for agents and usage, a built-in theme, native menus and a history importer. **Pull
requests are welcome**: bug fixes, features, themes, translations, and ports such as macOS or Linux.
The maintainer, [@brunobola](https://github.com/brunobola), decides what merges.

The root [CONTRIBUTING.md](../CONTRIBUTING.md) is T3 Code's policy for T3 Code. It does not apply to
Blabs; this file does.

## Where to send things

- **Pull requests:** open them on `brunobola/blabs` against `main`. Never open them on
  `pingdotgg/t3code`.
- **Issues:** use [brunobola/blabs issues](https://github.com/brunobola/blabs/issues) for anything
  only in Blabs: the status bar, themes, menus, history import, connecting to T3 Code, the installer.
  Give your Blabs version and the T3 Code version you connect to.
- **Ideas and questions:** use [Discussions](https://github.com/brunobola/blabs/discussions).
- **Stock T3 Code bugs:** if it also happens in the official T3 Code app, report it
  [upstream](https://github.com/pingdotgg/t3code/issues). The fix reaches Blabs with the next sync.
- **Big changes:** for a new feature area, a port, or anything that touches many T3 Code files, open
  an issue first, so we agree on the shape before you build it.
- **Security problems:** follow [SECURITY.md](./SECURITY.md). Do not open a public issue.

## Build and run from source

You need Windows, Git, PowerShell 7 and [nvm for Windows](https://github.com/coreybutler/nvm-windows).
Install the Node version in `package.json` (`engines.node`); `fork/vp.ps1` picks it for you.

```powershell
git clone https://github.com/brunobola/blabs.git blabs
cd blabs
pwsh -NoProfile -File fork/vp.ps1 i
pwsh -NoProfile -File fork/vp.ps1 run dev --home-dir .t3
```

Always pass `--home-dir .t3`, so the dev server keeps its data in the checkout and never touches the
data of an installed T3 Code (`~/.t3`) or Blabs (`~/.blabs`). To build the installer, run
`pwsh -NoProfile -File fork/release.ps1 -NoInstall`.

## Keep upstream merges clean

Blabs merges T3 Code often, so a change that conflicts with upstream costs every future sync.

- Put Blabs code in Blabs-owned places where you can: `apps/web/src/fork/`, `apps/desktop/src/fork/`,
  `fork/`, `assets/fork/` and `scripts/lib/desktop-flavor.ts`.
- When you must touch a T3 Code file, keep the change small and name it in the PR.
- Do not change T3 Code's database migrations or wire contracts for a Blabs-only feature.
- Do not hard-code the official app's identity: the `T3 Code` name, `com.t3tools.t3code`, `~/.t3`, or
  the `t3code://` protocol. Blabs has its own name, app ID and data folders.

## What a good PR looks like

- **One problem per PR.** Include everything the change needs (code, tests, translations, docs).
  Cleanups and a second fix go in their own PRs.
- **Show that it works.** Say how you found the bug or what the feature changes, how you checked it,
  and what you saw. "Tests pass" is not enough. UI changes need before and after screenshots; add a
  short video for motion or timing. Upload them to the PR, do not commit them.
- **Translate new UI text.** Run `vp run i18n:generate` in `apps/web`, then fill in every locale.
- **Agents are fine.** If an agent wrote or helped with the code, end the PR with the model and
  harness, and review the result yourself before you open it.

## Checks before a PR

Run these from the repo root:

```powershell
pwsh -NoProfile -File fork/vp.ps1 run check:changed upstream/main   # format, lint, typecheck, tests
pwsh -NoProfile -File fork/vp.ps1 run i18n:check                    # UI strings and translations
```

This repository doesn't run GitHub Actions, so a PR gets no automatic CI. The maintainer runs the
checks before merging. Say in your PR which checks you ran.

## Legal

The source is MIT-licensed; see [LICENSE](../LICENSE). By contributing, you agree your contribution is
released under the same license. "T3 Code" and its branding belong to T3 Tools, Inc.
([TRADEMARK.md](../TRADEMARK.md)). Do not add T3 logos or present Blabs as official T3 Code.
