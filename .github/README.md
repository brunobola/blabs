<!-- Blabs logo (BolaLabs artwork only, never a T3 logo), centred, about 96 px. -->

<h1 align="center">Blabs</h1>

<p align="center"><strong>Agent studio by BolaLabs</strong></p>

<p align="center">
  <a href="https://github.com/OWNER/REPO/releases/latest"><strong>Download for Windows</strong></a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#build-from-source">Build from source</a> ·
  <a href="./README.pt.md">Português</a>
</p>

> [!IMPORTANT]
> **Blabs is an unofficial fork of T3 Code.** It is not affiliated with, endorsed by, or maintained by
> T3 Tools, Inc. "T3 Code" is a trademark of T3 Tools, Inc. and is used here only to say where the
> source code comes from. For the official app, go to [t3.codes](https://t3.codes).

<!-- Hero screenshot: Blabs and the official T3 Code app side by side, showing the same thread. -->

Blabs is a desktop studio for coding agents. It is built on the open-source
[T3 Code](https://github.com/pingdotgg/t3code) and adds BolaLabs' own look, menus and history tools.
It installs next to the official T3 Code app and shows the same threads, live.

## Credit

Blabs exists because the T3 team builds [T3 Code](https://t3.codes) in the open and publishes its source
under the MIT license. Almost everything you use in Blabs is their work: the agents, threads, worktrees,
remote access and the speed. Thank you.

If you only want T3 Code, use the official app. Blabs is for people who want T3 Code with the
extras below.

## Features

- **BolaLabs themes.** Built-in dark and light themes made for long sessions.
- **Your choice of menus.** Keep native menus, now with icons, or use in-app menus that follow the theme.
- **Your full history.** Import older Claude Code, Codex, Pi and OpenCode sessions with
  t3code-session-manager, going back further than T3 Code's 30-day window.
  <!-- Link to the public t3code-session-manager repository. -->
- **Side by side with T3 Code.** Blabs uses the official app's server, so both apps show the same
  threads at the same time.
- **One-click connect.** Pair Blabs with the T3 Code app on the same computer in one step.
- **Stays close to T3 Code.** Each release merges the latest T3 Code `main` branch, the code T3 Code's
  nightly builds come from.

<!-- Short video: switching theme and menu style, then importing history. -->

## How it works

One server, two apps.

1. The official T3 Code app runs the server. It owns your threads, settings and agent sessions.
2. Blabs starts without a server of its own and connects to that server as a remote environment.
3. Both apps read and write the same threads, so a change in one shows up in the other right away.

Blabs has its own install folder, profile and app ID. It does not replace T3 Code, does not install the
`t3` command and does not take over `t3code://` links.

**Limitation:** Blabs needs the official T3 Code app to be open. If you quit T3 Code, Blabs has no
server until you open it again.

<!-- Diagram: T3 Code app (server) <- Blabs (client), both showing the same thread list. -->

## Install

Blabs is Windows only for now.

1. Install and open the official [T3 Code](https://t3.codes/download) app.
2. Download the latest `Blabs-<version>-x64.exe` from
   [Releases](https://github.com/OWNER/REPO/releases/latest) and run it.
3. The installer is not code signed yet, so Windows SmartScreen may warn you. Choose
   **More info**, then **Run anyway**.
4. Open Blabs and connect it to T3 Code.

To connect by hand, open T3 Code and go to **Settings → Sharing & access → Authorized clients →
Create link**. Then in Blabs choose **Add environment** and paste the link or code.

## Updating

Blabs checks this repository's releases and offers each new version in the app, the same way the
official app updates. It never reads T3 Code's update feed, so the two apps update on their own.

Each update is checked against the SHA-512 hash in the release's `latest.yml` before it installs.
Because the installer is not signed, there is no publisher signature check yet.

## Build from source

You need Windows, Git, PowerShell 7, [nvm for Windows](https://github.com/coreybutler/nvm-windows) and
either Rust or the official T3 Code app installed (the build reuses its resource monitor).

```powershell
git clone https://github.com/OWNER/REPO.git blabs
cd blabs
nvm install <the version in package.json "engines.node">
pwsh -NoProfile -File fork/vp.ps1 i
pwsh -NoProfile -File fork/release.ps1 -NoInstall
```

The installer is written to `release/blabs`. Drop `-NoInstall` to install it as well, and add `-Sync`
to merge the latest T3 Code first. See the [development runbook](../docs/operations/00_development.md)
for the rest of the toolchain.

## Contributing

- **Bugs that also happen in T3 Code** belong to T3 Code. Report them on
  [pingdotgg/t3code](https://github.com/pingdotgg/t3code/issues) and follow its
  [contributing rules](../CONTRIBUTING.md). Please do not report Blabs bugs there.
- **Bugs and ideas that are only in Blabs** (themes, menus, history import, connecting, the installer)
  go in this repository's issues.

Tell us your Blabs version and the T3 Code version you connect to.

## License

The source code is under the [MIT License](../LICENSE). T3 Tools, Inc.'s copyright notice is kept as
the license requires. BolaLabs' changes are also MIT licensed. [NOTICE.md](../NOTICE.md) lists what
comes from T3 Code and what belongs to BolaLabs.

The MIT license does not cover trademarks. The T3 Code name, logos and icons belong to T3 Tools, Inc.
and are not part of Blabs' branding. See [TRADEMARK.md](../TRADEMARK.md).
