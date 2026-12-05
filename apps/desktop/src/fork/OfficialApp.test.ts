import { expect, it } from "@effect/vitest";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Sink from "effect/Sink";
import * as Stream from "effect/Stream";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";
import * as TestClock from "effect/testing/TestClock";

import { BLABS_FLAVOR } from "../app/DesktopFlavor.ts";
import { renderCliShim } from "../app/DesktopCliShim.ts";
import * as DesktopEnvironment from "../app/DesktopEnvironment.ts";
import * as OfficialApp from "./OfficialApp.ts";
import { BLABS_APP_NAME } from "./officialAppChannels.ts";

const HOME = "/home/user";
const ORIGIN = "http://127.0.0.1:3773";
const ENVIRONMENT_ID = "97a13f2d-f7eb-4793-93d3-f5ad698b3527";
const BLABS_ENV = {
  PATH: "",
  T3CODE_HOME: `${HOME}/.blabs`,
  T3CODE_DESKTOP_FLAVOR: "blabs",
  t3code_desktop_app_user_model_id: "com.bolalabs.blabs",
  ELECTRON_RUN_AS_NODE: "1",
  KEEP: "yes",
};

interface Spawned {
  readonly command: string;
  readonly args: ReadonlyArray<string>;
  readonly env: Record<string, string>;
  readonly extendEnv: boolean | undefined;
}

const handle = (stdout: string, exitCode: number) =>
  ChildProcessSpawner.makeHandle({
    pid: ChildProcessSpawner.ProcessId(1),
    exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(exitCode)),
    exitStatus: Effect.succeed({ _tag: "Exited", code: ChildProcessSpawner.ExitCode(exitCode) }),
    isRunning: Effect.succeed(false),
    kill: () => Effect.void,
    unref: Effect.succeed(Effect.void),
    stdin: Sink.drain,
    stdout: Stream.make(new TextEncoder().encode(stdout)),
    stderr: Stream.empty,
    all: Stream.empty,
    getInputFd: () => Sink.drain,
    getOutputFd: () => Stream.empty,
  });

const setup = (input: {
  readonly platform?: NodeJS.Platform;
  readonly files?: Record<string, string>;
  readonly alive?: (pid: number) => boolean;
  readonly descriptor?: boolean;
  readonly run?: (spawned: Spawned) => { readonly stdout: string; readonly exitCode: number };
  readonly ownExecutable?: string;
}) => {
  const files = new Map(Object.entries(input.files ?? {}));
  const spawned: Array<Spawned> = [];
  const noop = FileSystem.makeNoop({});
  const fileSystem = FileSystem.makeNoop({
    exists: (path) => Effect.succeed(files.has(path)),
    readFileString: (path) => {
      const content = files.get(path);
      return content === undefined ? noop.readFileString(path) : Effect.succeed(content);
    },
  });
  const spawner = ChildProcessSpawner.make((command) =>
    Effect.sync(() => {
      const { options } = command as unknown as {
        readonly options: { readonly env?: Record<string, string>; readonly extendEnv?: boolean };
      };
      const standard = command as unknown as {
        readonly command: string;
        readonly args: ReadonlyArray<string>;
      };
      const entry = {
        command: standard.command,
        args: standard.args,
        env: options.env ?? {},
        extendEnv: options.extendEnv,
      };
      spawned.push(entry);
      // The official server (pid 4242 in runtimeJson) owns the origin's port.
      const listener = entry.command.endsWith("netstat.exe")
        ? {
            stdout: `  TCP    0.0.0.0:${new URL(ORIGIN).port}    0.0.0.0:0    LISTENING    4242
`,
            exitCode: 0,
          }
        : undefined;
      const result = listener ?? input.run?.(entry) ?? { stdout: "", exitCode: 0 };
      return handle(result.stdout, result.exitCode);
    }),
  );
  const httpClient = HttpClient.make((request) =>
    input.descriptor === false
      ? Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 503 })))
      : Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            Response.json({
              environmentId: ENVIRONMENT_ID,
              label: "PC",
              serverVersion: "0.1.14",
            }),
          ),
        ),
  );
  const service = Effect.gen(function* () {
    const path = yield* Path.Path;
    return yield* OfficialApp.make({ isProcessAlive: input.alive ?? (() => true) }).pipe(
      Effect.provideService(
        DesktopEnvironment.DesktopEnvironment,
        DesktopEnvironment.DesktopEnvironment.of({
          path,
          platform: input.platform ?? "linux",
          homeDirectory: HOME,
        } as unknown as DesktopEnvironment.DesktopEnvironment["Service"]),
      ),
      Effect.provideService(FileSystem.FileSystem, fileSystem),
      Effect.provideService(HttpClient.HttpClient, httpClient),
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
      Effect.provideService(HostProcess.Environment, { ...BLABS_ENV }),
      Effect.provideService(HostProcess.ExecutablePath, input.ownExecutable ?? "/opt/Blabs/Blabs"),
    );
  }).pipe(Effect.provide(Path.layer));
  return { files, spawned, service };
};

const runtimeJson = (origin = ORIGIN) =>
  JSON.stringify({ version: 1, pid: 4242, host: "0.0.0.0", port: 3773, origin });

it.effect("the preload's Blabs name matches the flavor's", () =>
  Effect.sync(() => expect(BLABS_APP_NAME).toBe(BLABS_FLAVOR.baseName)),
);

it.effect("drops what Blabs set for itself from a child's environment", () =>
  Effect.sync(() => {
    expect(OfficialApp.sanitizeChildEnv(BLABS_ENV)).toEqual({ PATH: "", KEEP: "yes" });
  }),
);

it.effect.each([
  ["http://127.0.0.1:3773", "http://127.0.0.1:3773"],
  ["http://localhost:3773/", "http://localhost:3773"],
  ["http://[::1]:3773", "http://[::1]:3773"],
  ["http://0.0.0.0:3773", null],
  ["http://192.168.1.10:3773", null],
  ["file:///tmp", null],
  ["not a url", null],
] as const)("accepts only loopback origins: %s", ([origin, expected]) =>
  Effect.sync(() => expect(Option.getOrNull(OfficialApp.loopbackOrigin(origin))).toBe(expected)),
);

it.effect("detects the running official server only when its pid is alive and it answers", () =>
  Effect.gen(function* () {
    const runtime = `${HOME}/.t3/userdata/server-runtime.json`;
    const running = setup({ files: { [runtime]: runtimeJson() } });
    expect(yield* (yield* running.service).detect).toEqual({
      state: "running",
      origin: ORIGIN,
      environmentId: ENVIRONMENT_ID,
      serverVersion: "0.1.14",
    });
    // A stale file, a remote origin, and a server that does not answer are all "not running";
    // with no official app found off Windows, that reads as not installed.
    for (const stopped of [
      setup({ files: { [runtime]: runtimeJson() }, alive: () => false }),
      setup({ files: { [runtime]: runtimeJson("http://192.168.1.10:3773") } }),
      setup({ files: { [runtime]: runtimeJson() }, descriptor: false }),
      setup({ files: { [runtime]: "{" } }),
      setup({}),
    ]) {
      expect(yield* (yield* stopped.service).detect).toEqual({ state: "not-installed" });
    }
  }),
);

const UNINSTALL_QUERY = (root: string) =>
  [
    "",
    "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\labs",
    "    DisplayName    REG_SZ    T3 Code Labs 0.1.13-labs.1",
    `    DisplayIcon    REG_SZ    ${root}/labs/T3 Code Labs.exe,0`,
    "",
    "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\blabs",
    "    DisplayName    REG_SZ    Blabs 0.1.13",
    `    DisplayIcon    REG_SZ    ${root}/blabs/Blabs.exe,0`,
    "",
    "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\official",
    "    DisplayName    REG_SZ    T3 Code (Nightly) 0.1.14-nightly.1",
    `    UninstallString    REG_SZ    "${root}/official/Uninstall T3 Code (Nightly).exe" /currentuser`,
    `    DisplayIcon    REG_SZ    ${root}/official/T3 Code (Nightly).exe,0`,
    "",
  ].join("\r\n");

const officialExe = "/apps/official/T3 Code (Nightly).exe";

it.effect("locates the official app from its uninstall entry, never a fork", () =>
  Effect.gen(function* () {
    const regRun = (spawned: Spawned) => ({
      stdout: spawned.args.includes("/s") ? UNINSTALL_QUERY("/apps") : "",
      exitCode: spawned.args.includes("/s") ? 0 : 1,
    });
    const installed = setup({
      platform: "win32",
      files: {
        "/apps/labs/T3 Code Labs.exe": "",
        "/apps/blabs/Blabs.exe": "",
        [officialExe]: "",
      },
      run: regRun,
    });
    const service = yield* installed.service;
    expect(yield* service.locateApp).toEqual(Option.some(officialExe));
    expect(yield* service.detect).toEqual({ state: "not-running" });
    expect(installed.spawned.every((entry) => entry.env.T3CODE_HOME === undefined)).toBe(true);

    // Only forks installed: nothing to launch.
    const forksOnly = setup({
      platform: "win32",
      files: { "/apps/labs/T3 Code Labs.exe": "", "/apps/blabs/Blabs.exe": "" },
      run: regRun,
    });
    expect(yield* (yield* forksOnly.service).locateApp).toEqual(Option.none());

    // The URL handler is preferred, but never when it points at this app itself.
    const self = setup({
      platform: "win32",
      ownExecutable: "/apps/other/T3 Code.exe",
      files: { "/apps/other/T3 Code.exe": "", [officialExe]: "" },
      run: (spawned) =>
        spawned.args.includes("/ve")
          ? {
              stdout: [
                "HKEY_CURRENT_USER\\Software\\Classes\\t3code\\shell\\open\\command",
                '    (Default)    REG_SZ    "/apps/other/T3 Code.exe" "%1"',
              ].join("\r\n"),
              exitCode: 0,
            }
          : regRun(spawned),
    });
    expect(yield* (yield* self.service).locateApp).toEqual(Option.some(officialExe));
  }),
);

it.effect("reads the official t3.cmd launcher, including escaped percent signs", () =>
  Effect.sync(() => {
    const shim = renderCliShim({
      target: {
        kind: "windows",
        executable: "C:\\Programs\\100%\\T3 Code.exe",
        entry: "C:\\Programs\\100%\\resources\\server.asar\\apps\\server\\dist\\bin.mjs",
      },
      shimPath: "C:\\Users\\me\\.t3\\bin\\t3.cmd",
      t3Home: "C:\\Users\\me\\.t3",
    });
    expect(OfficialApp.parseWindowsCliShim(shim)).toEqual(
      Option.some({
        executable: "C:\\Programs\\100%\\T3 Code.exe",
        entry: "C:\\Programs\\100%\\resources\\server.asar\\apps\\server\\dist\\bin.mjs",
      }),
    );
    expect(OfficialApp.parseWindowsCliShim('"C:\\evil.exe" "x" %*')).toEqual(Option.none());
  }),
);

it.effect("issues a pairing credential with the official CLI against ~/.t3", () =>
  Effect.gen(function* () {
    const runtime = `${HOME}/.t3/userdata/server-runtime.json`;
    const shim = renderCliShim({
      target: { kind: "windows", executable: officialExe, entry: "/apps/official/bin.mjs" },
      shimPath: `${HOME}/.t3/bin/t3.cmd`,
      t3Home: `${HOME}/.t3`,
    });
    const output = JSON.stringify({
      id: "pairing-1",
      credential: "SECRET-TOKEN",
      label: OfficialApp.PAIRING_LABEL,
      scopes: [],
      expiresAt: "2026-11-29T12:05:00.000Z",
    });
    const pairing = setup({
      platform: "win32",
      files: { [runtime]: runtimeJson(), [`${HOME}/.t3/bin/t3.cmd`]: shim, [officialExe]: "" },
      run: () => ({ stdout: `starting\n${output}\n`, exitCode: 0 }),
    });
    expect(yield* (yield* pairing.service).createPairing).toEqual({
      state: "issued",
      host: ORIGIN,
      credential: "SECRET-TOKEN",
      environmentId: ENVIRONMENT_ID,
    });
    const cli = pairing.spawned.find((entry) => !entry.command.endsWith("netstat.exe"));
    expect(cli?.command).toBe(officialExe);
    expect(cli?.args).toEqual([
      "/apps/official/bin.mjs",
      "auth",
      "pairing",
      "create",
      "--json",
      "--ttl",
      "5m",
      "--label",
      "Blabs on this PC",
      "--base-dir",
      expect.stringMatching(/[\\/]home[\\/]user[\\/]\.t3$/),
    ]);
    expect(cli?.extendEnv).toBe(false);
    expect(cli?.env).toEqual({ PATH: "", KEEP: "yes", ELECTRON_RUN_AS_NODE: "1" });

    const files = { [runtime]: runtimeJson(), [`${HOME}/.t3/bin/t3`]: "#!/bin/sh" };
    for (const [result, expected] of [
      [{ stdout: output, exitCode: 1 }, "failed"],
      [{ stdout: "Error: no", exitCode: 0 }, "failed"],
      [{ stdout: '{"credential":""}', exitCode: 0 }, "failed"],
    ] as const) {
      const failing = setup({ files, run: () => result });
      expect(yield* (yield* failing.service).createPairing).toEqual({ state: expected });
    }
    expect(
      yield* (yield* setup({ files: { [runtime]: runtimeJson() } }).service).createPairing,
    ).toEqual({ state: "cli-missing" });
    const stopped = setup({ files: { [`${HOME}/.t3/bin/t3`]: "" } });
    expect(yield* (yield* stopped.service).createPairing).toEqual({ state: "not-running" });
    expect(stopped.spawned).toEqual([]);
  }),
);

it.effect("launches the official app detached and waits for its server", () =>
  Effect.gen(function* () {
    const runtime = `${HOME}/.t3/userdata/server-runtime.json`;
    const launched = setup({
      platform: "win32",
      files: { [officialExe]: "" },
      run: (spawned) => {
        if (spawned.command === officialExe) launched.files.set(runtime, runtimeJson());
        return spawned.args.includes("/s")
          ? { stdout: UNINSTALL_QUERY("/apps"), exitCode: 0 }
          : { stdout: "", exitCode: spawned.command === officialExe ? 0 : 1 };
      },
    });
    const service = yield* launched.service;
    expect(yield* service.launch).toMatchObject({ state: "running", origin: ORIGIN });
    const app = launched.spawned.find((entry) => entry.command === officialExe);
    expect(app?.args).toEqual([]);
    expect(app?.env.T3CODE_HOME).toBeUndefined();
    expect(app?.env.ELECTRON_RUN_AS_NODE).toBeUndefined();
  }),
);

it.effect("stops waiting for the official app after a bounded time", () =>
  Effect.gen(function* () {
    const neverStarts = setup({
      platform: "win32",
      files: { [officialExe]: "" },
      run: (spawned) =>
        spawned.args.includes("/s")
          ? { stdout: UNINSTALL_QUERY("/apps"), exitCode: 0 }
          : { stdout: "", exitCode: spawned.command === officialExe ? 0 : 1 },
    });
    const service = yield* neverStarts.service;
    const fiber = yield* service.launch.pipe(Effect.forkChild);
    yield* TestClock.adjust("31 seconds");
    expect(yield* Fiber.join(fiber)).toEqual({ state: "not-running" });
    const polls = neverStarts.spawned.filter((entry) => entry.args.includes("/s")).length;
    expect(polls).toBe(1);
  }),
);

it.effect("trusts the runtime file only when its pid listens on its port", () =>
  Effect.sync(() => {
    const netstat = [
      "",
      "Active Connections",
      "",
      "  Proto  Local Address          Foreign Address        State           PID",
      "  TCP    0.0.0.0:3773           0.0.0.0:0              LISTENING       133032",
      "  TCP    127.0.0.1:3774         0.0.0.0:0              LISTENING       999",
      "  TCP    127.0.0.1:50000        127.0.0.1:3773         ESTABLISHED     4242",
      "  TCP    [::]:3773              [::]:0                 LISTENING       133032",
    ].join("\r\n");
    expect(OfficialApp.listenerBelongsToPid(netstat, 3773, 133032)).toBe(true);
    expect(OfficialApp.listenerBelongsToPid(netstat, 3773, 999)).toBe(false);
    expect(OfficialApp.listenerBelongsToPid(netstat, 3774, 133032)).toBe(false);
    expect(OfficialApp.listenerBelongsToPid(netstat, 37730, 133032)).toBe(false);
    expect(OfficialApp.listenerBelongsToPid(netstat, 50000, 4242)).toBe(false);
  }),
);
