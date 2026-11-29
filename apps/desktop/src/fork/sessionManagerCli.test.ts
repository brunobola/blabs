import { describe, expect, it } from "vite-plus/test";

import {
  interpretRun,
  parseStatus,
  sessionManagerEnv,
  summarizePlan,
  terminalLaunch,
  type ProcessOutcome,
} from "./sessionManagerCli.ts";

const outcome = (exitCode: number, stdout = "", stderr = ""): ProcessOutcome => ({
  exitCode,
  stdout,
  stderr,
});

describe("sessionManagerEnv", () => {
  it("drops Blabs' own variables in any case and keeps the rest", () => {
    expect(
      sessionManagerEnv({
        PATH: "/bin",
        Path: "C:\\bin",
        T3CODE_HOME: "/home/me/.blabs",
        t3code_desktop_flavor: "blabs",
        T3CODE_DESKTOP_APP_USER_MODEL_ID: "com.bolalabs.blabs",
        CLAUDE_CONFIG_DIR: "/home/me/.claude-work",
        ELECTRON_RUN_AS_NODE: "1",
        T3CODE_PORT: "3773",
        EMPTY: undefined,
      }),
    ).toEqual({ PATH: "/bin", Path: "C:\\bin", T3CODE_PORT: "3773" });
  });
});

describe("parseStatus", () => {
  it("reads t3sm's status --json", () => {
    const status = parseStatus(
      JSON.stringify({
        version: 2,
        ran: true,
        level: "needs-you",
        items: [
          {
            level: "needs-you",
            key: "watcher-not-running",
            text: "\u001b[1mThe watcher is not running\u001b[0m",
            command: "t3sm schedule restart",
          },
          { level: "info", key: "update-available", text: "0.7.0 is out", command: null },
          { level: "info", key: "broken" },
        ],
        pendingImports: { count: 12, source: "sync", at: null },
        lastSync: { at: "2026-11-28T10:00:00.000Z", outcome: "imported", runId: "r1" },
        nextSync: null,
        watcher: { running: true, pid: 4, version: "0.6.0", stale: true },
        update: { installed: "0.6.0", available: "0.7.0", failure: null, lastInstalled: null },
        runInProgress: null,
        lastOrganize: { runId: "r2", at: "2026-11-27T10:00:00.000Z", changes: 3, reverted: 0 },
        plugin: [],
        t3Code: { running: true, version: "0.0.30" },
      }),
    );
    expect(status).toEqual({
      ran: true,
      level: "needs-you",
      officialAppRunning: true,
      officialAppVersion: "0.0.30",
      lastSync: { at: "2026-11-28T10:00:00.000Z", outcome: "imported" },
      nextSyncAt: null,
      pendingImports: 12,
      watcher: "stale",
      runInProgress: false,
      lastOrganize: { at: "2026-11-27T10:00:00.000Z", changes: 3 },
      updateAvailable: "0.7.0",
      items: [
        { needsYou: true, text: "The watcher is not running", command: "t3sm schedule restart" },
        { needsYou: false, text: "0.7.0 is out", command: null },
      ],
    });
  });

  it("knows a machine t3sm never ran on, and refuses what is not its JSON", () => {
    expect(parseStatus('{"version":2,"ran":false}')).toMatchObject({
      ran: false,
      officialAppRunning: null,
      watcher: "none",
    });
    expect(parseStatus("All good")).toBeNull();
    expect(parseStatus("[]")).toBeNull();
  });
});

describe("summarizePlan", () => {
  it("counts what the plan would do without passing the sessions on", () => {
    expect(
      summarizePlan(
        JSON.stringify({
          version: 1,
          instancesToCreate: [{ id: "claude-work" }],
          projectsToCreate: [{ root: "C:/a" }, { root: "C:/b" }],
          decisionsPending: [
            { key: "automated", sessions: 4, folders: 1 },
            { key: "home", sessions: 2, folders: 1 },
          ],
          warnings: ["one"],
          items: [
            { action: { kind: "import" } },
            { action: { kind: "import" } },
            { action: { kind: "convert-import" } },
            { action: { kind: "skip", reason: "already-in-t3" } },
            { action: { kind: "skip", reason: "active" } },
          ],
        }),
      ),
    ).toEqual({
      toImport: 2,
      toConvert: 1,
      alreadyInT3: 1,
      skipped: 1,
      projectsToCreate: 2,
      accountsToCreate: 1,
      decisionsPending: 6,
      warnings: 1,
    });
  });
});

describe("interpretRun", () => {
  it.each([
    ["the official app is closed", "sync", outcome(3), { kind: "official-app-not-running" }],
    [
      "another run holds the lock",
      "organize",
      outcome(0, "Another t3sm run is in progress.\n"),
      { kind: "busy" },
    ],
    [
      "an import with failures",
      "sync",
      outcome(5, "Imported 3", "1 failed"),
      { kind: "done", action: "sync", partial: true, output: "Imported 3\n1 failed", plan: null },
    ],
    [
      "exit 5 outside sync",
      "organize",
      outcome(5, "", "boom"),
      { kind: "failed", reason: "exit", exitCode: 5, detail: "boom" },
    ],
    [
      "an unexpected answer from T3 Code",
      "syncPreview",
      outcome(4, "partial output", ""),
      { kind: "failed", reason: "exit", exitCode: 4, detail: "partial output" },
    ],
    [
      "a plan that is not JSON",
      "plan",
      outcome(0, "Plan written to plan.md"),
      { kind: "failed", reason: "output", exitCode: 0, detail: "Plan written to plan.md" },
    ],
    [
      "a dry run",
      "organizePreview",
      outcome(0, "\u001b[32mWould archive 2 threads\u001b[0m\r\n"),
      {
        kind: "done",
        action: "organizePreview",
        partial: false,
        output: "Would archive 2 threads",
        plan: null,
      },
    ],
  ] as const)("maps %s", (_name, action, result, expected) => {
    expect(interpretRun(action, result)).toEqual(expected);
  });

  it("returns the plan's counts", () => {
    expect(interpretRun("plan", outcome(0, '{"items":[{"action":{"kind":"import"}}]}'))).toEqual({
      kind: "done",
      action: "plan",
      partial: false,
      output: "",
      plan: expect.objectContaining({ toImport: 1 }),
    });
  });
});

describe("terminalLaunch", () => {
  it("opens a console with fixed words and refuses a path cmd.exe would expand", () => {
    expect(
      terminalLaunch({
        platform: "win32",
        binary: "C:\\Users\\Me (Work)\\AppData\\Roaming\\npm\\t3sm.cmd",
        args: ["schedule", "install", "--watch"],
        linuxTerminal: null,
      }),
    ).toEqual({
      command:
        'start "t3sm" cmd.exe /d /s /k ""C:\\Users\\Me (Work)\\AppData\\Roaming\\npm\\t3sm.cmd" schedule install --watch"',
      args: [],
      shell: true,
    });
    for (const binary of ['C:\\a"b\\t3sm.cmd', "C:\\%USERNAME%\\t3sm.cmd"]) {
      expect(
        terminalLaunch({ platform: "win32", binary, args: ["start"], linuxTerminal: null }),
      ).toBeNull();
    }
    expect(
      terminalLaunch({
        platform: "linux",
        binary: "/usr/bin/t3sm",
        args: ["start"],
        linuxTerminal: "/usr/bin/x-terminal-emulator",
      }),
    ).toEqual({
      command: "/usr/bin/x-terminal-emulator",
      args: ["-e", "/usr/bin/t3sm", "start"],
      shell: false,
    });
    expect(
      terminalLaunch({ platform: "darwin", binary: "/t3sm", args: ["start"], linuxTerminal: null }),
    ).toBeNull();
  });
});
