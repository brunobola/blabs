First release of Blabs, a Windows desktop app for coding agents built on T3 Code (`{base}`).

Blabs runs next to the official T3 Code app and connects to its server, so both apps show the same
threads, live.

## What's in it

- **Status bar** at the bottom of the window: the connected computer, agents working, threads
  waiting for you (click to open one), usage left for Claude and Codex, and a warning under heavy
  load. It reads what the app already receives, with no extra requests.
- **BolaLabs themes**, dark and light, plus a colors-only variant.
- **Menus your way**: native menus with icons, or in-app menus that follow the theme.
- **History import page** for [t3sm](https://www.npmjs.com/package/t3code-session-manager), installed
  separately, to bring older Claude Code, Codex, Pi and OpenCode sessions into your threads.
- **One-click connect** to the T3 Code app on the same computer.
- **Its own identity**: name, icon, install folder and data folder, so nothing collides with the
  official app.

## Before you install

- Install and open the official [T3 Code](https://t3.codes/download) app first. Blabs has no server
  of its own.
- The installer is not code signed yet. If Windows SmartScreen warns you, choose **More info**, then
  **Run anyway**.
- Updates are manual for now: download new versions from Releases.

Blabs is an unofficial fork of T3 Code. It is not affiliated with, endorsed by, or maintained by T3
Tools, Inc.
