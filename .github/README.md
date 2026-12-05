<p align="center"><img src="../assets/fork/blabs-icon.svg" width="96" height="96" alt="Blabs icon"></p>

<h1 align="center">Blabs</h1>

<p align="center"><strong>Agent studio by BolaLabs</strong></p>

<p align="center">
  <a href="https://github.com/brunobola/blabs/releases/latest"><strong>Download for Windows</strong></a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#build-from-source">Build from source</a> ·
  <a href="./README.pt.md">Português</a>
</p>

> [!IMPORTANT]
> **Blabs is an unofficial fork of T3 Code.** It is not affiliated with, endorsed by, or maintained by
> T3 Tools, Inc. "T3 Code" is a trademark of T3 Tools, Inc. and is used here only to say where the
> source code comes from. For the official app, go to [t3.codes](https://t3.codes).

Blabs is a Windows desktop app for coding agents, built on the open-source
[T3 Code](https://github.com/pingdotgg/t3code). It runs next to the official T3 Code app, on the same
server, so both apps show the same threads, live. **It needs the official T3 Code app installed and
open.**

<p align="center"><img src="media/blabs.png" width="900" alt="Blabs with a project open. The status bar at the bottom shows the connected computer, one agent working and the usage left for Codex and Claude."></p>

## Features

- **Status bar.** A thin bar at the bottom of the window shows:
  - whether your computer is connected;
  - how many agents are working and how many threads are waiting for you (click to open one);
  - the usage left for providers that report limits, such as Claude and Codex;
  - a warning when the machine is under heavy load.

  It reads what the app already receives, with no extra requests. Right-click it to hide items, or
  turn it off in **Settings → Labs**.

- **BolaLabs themes.** Built-in dark and light themes made for long sessions, plus a colors-only
  variant. Right-click any theme card for its actions. Themes installed with `t3 theme set` can be
  removed too: Blabs moves the file to the Recycle Bin, so you can restore it.
- **Your choice of menus.** Keep native menus, with icons on every right-click menu, or use in-app
  menus that follow the theme.
- **History import page.** Settings has a page that drives
  [t3sm](https://www.npmjs.com/package/t3code-session-manager), a separate tool you install with npm,
  to bring older Claude Code, Codex, Pi and OpenCode sessions into your threads.
- **One-click connect.** Pair Blabs with the T3 Code app on the same computer in one step.
- **Its own identity.** Its own name, icon, install folder and data folder, so nothing collides with
  the official app.
- **Stays close to T3 Code.** Each release merges the latest T3 Code `main` branch, the code T3
  Code's nightly builds come from.

## How it works

One server, two apps.

1. The official T3 Code app runs the server. It owns your threads, settings and agent sessions.
2. Blabs starts without a server of its own and connects to that server as a remote environment.
3. Both apps read and write the same threads, so a change in one shows up in the other right away.

Blabs has its own install folder, profile and app ID. It does not replace T3 Code, does not install
the `t3` command and does not take over `t3code://` links.

**Limitation:** if you quit T3 Code, Blabs has no server until you open it again.

## Install

1. Install and open the official [T3 Code](https://t3.codes/download) app.
2. Download the latest `Blabs-<version>-x64.exe` from
   [Releases](https://github.com/brunobola/blabs/releases/latest) and run it.
3. The installer is not code signed yet, so Windows SmartScreen may warn you. Choose
   **More info**, then **Run anyway**.
4. Open Blabs and choose **Connect to T3 Code on this PC**.

To connect by hand, open T3 Code and go to **Settings → Sharing & access → Authorized clients →
Create link**. Then in Blabs choose **Add environment** and paste the link or code.

## Updating

Download each new version from [Releases](https://github.com/brunobola/blabs/releases/latest) and run it
over the old one. Your settings and connection stay. Blabs never reads T3 Code's update feed, so the
two apps update on their own.

In-app updates stay off while the installer is unsigned: without a signature, whoever can publish
releases here could ship code to every install.

## Security

Once paired, Blabs has the same access to your T3 Code server as the official app: it can read your
threads and start agents. You can remove that access any time in T3 Code under
**Settings → Sharing & access → Authorized clients**. The History import page runs t3sm on your
computer.

## Uninstall

1. Uninstall **Blabs** from Windows **Settings → Apps → Installed apps**.
2. In T3 Code, remove "Blabs on this PC" under **Settings → Sharing & access → Authorized clients**.
3. Optional: delete `%APPDATA%\blabs` and `%USERPROFILE%\.blabs`. Your threads are not there: they
   stay in T3 Code.

## Build from source

You need Windows, Git, PowerShell 7, [nvm for Windows](https://github.com/coreybutler/nvm-windows)
and either Rust or the official T3 Code app installed (the build reuses its resource monitor).

```powershell
git clone https://github.com/brunobola/blabs.git blabs
cd blabs
nvm install <the version in package.json "engines.node">
pwsh -NoProfile -File fork/vp.ps1 i
pwsh -NoProfile -File fork/release.ps1 -NoInstall
```

The installer is written to `release/blabs`. Drop `-NoInstall` to install it as well, and add
`-Sync` to merge the latest T3 Code first. See the
[development runbook](../docs/operations/00_development.md) for the rest of the toolchain.

## Contributing

Pull requests are welcome, including features, themes, translations and ports such as macOS or
Linux. Open them here against `main`, never on T3 Code. The
[contributing guide](./CONTRIBUTING.md) has the build steps, the checks and what a good PR looks like.

- **Bugs that are only in Blabs** (status bar, themes, menus, history import, connecting, the
  installer) go in this repository's issues. Ideas and questions go in
  [Discussions](https://github.com/brunobola/blabs/discussions). Tell us your Blabs version and the T3 Code version
  you connect to.
- **Bugs that also happen in T3 Code** belong to T3 Code. Report them on
  [pingdotgg/t3code](https://github.com/pingdotgg/t3code/issues) and follow its
  [contributing rules](../CONTRIBUTING.md). Please do not report Blabs bugs there.

## Why "Blabs"

It's short for BolaLabs. _Bola_ is Portuguese for ball, which is the ball on the icon. And yes, to
blab is to talk a lot, which fairly describes a window full of coding agents. The status bar is there
so you know which one is talking to you.

## Credit

Blabs exists because the T3 team builds [T3 Code](https://t3.codes) in the open and publishes its
source under the MIT license. Almost everything you use in Blabs is their work: the agents, threads,
worktrees, remote access and the speed. Thank you. If you only want T3 Code, use the official app.

The BolaLabs theme started from [T3 Clawd](https://github.com/rohit3a/t3-clawd) by rohit3a (MIT).

## License

The source code is under the [MIT License](../LICENSE). T3 Tools, Inc.'s copyright notice is kept as
the license requires. BolaLabs' changes are also MIT licensed. [NOTICE.md](../NOTICE.md) lists what
comes from T3 Code, what comes from T3 Clawd and what belongs to BolaLabs.

The MIT license does not cover trademarks. The T3 Code name, logos and icons belong to T3 Tools, Inc.
and are not part of Blabs' branding. See [TRADEMARK.md](../TRADEMARK.md).
