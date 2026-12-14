// oxlint-disable t3code/no-mock-soup-in-tests -- Fork test written before upstream banned mocks; it stubs the Blabs flavor flag and Electron, which have no in-memory layer.
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Sink from "effect/Sink";
import * as Stream from "effect/Stream";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";
import { vi } from "vite-plus/test";

vi.mock("electron", () => ({}));

import * as DesktopConfig from "../app/DesktopConfig.ts";
import * as DesktopEnvironment from "../app/DesktopEnvironment.ts";
import * as DesktopIpc from "../ipc/DesktopIpc.ts";
import * as Channels from "./sessionManagerChannels.ts";
import { installSessionManagerIpc } from "./sessionManagerIpc.ts";
import * as SessionManager from "./SessionManager.ts";

interface Spawned {
  readonly command: string;
  readonly args: ReadonlyArray<string>;
  readonly env: Record<string, string | undefined>;
}

/** A t3sm that answers by command line; anything else exits 2 like an unknown option. */
const fakeT3sm = (answers: Record<string, { exitCode: number; stdout: string }>) => {
  const spawned: Spawned[] = [];
  const spawner = ChildProcessSpawner.make((command) =>
    Effect.sync(() => {
      const {
        command: file,
        args,
        options,
      } = command as unknown as {
        readonly command: string;
        readonly args: ReadonlyArray<string>;
        readonly options: { readonly env?: Record<string, string> };
      };
      spawned.push({ command: file, args, env: options.env ?? {} });
      const answer = answers[args.join(" ")] ?? { exitCode: 2, stdout: "" };
      return ChildProcessSpawner.makeHandle({
        pid: ChildProcessSpawner.ProcessId(1),
        exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(answer.exitCode)),
        exitStatus: Effect.succeed({
          _tag: "Exited",
          code: ChildProcessSpawner.ExitCode(answer.exitCode),
        }),
        isRunning: Effect.succeed(false),
        kill: () => Effect.void,
        unref: Effect.succeed(Effect.void),
        stdin: Sink.drain,
        stdout: Stream.make(new TextEncoder().encode(answer.stdout)),
        stderr: Stream.empty,
        all: Stream.empty,
        getInputFd: () => Sink.drain,
        getOutputFd: () => Stream.empty,
      });
    }),
  );
  return { spawned, spawner };
};

const managerWith = (
  input: { prefix: string | null; home: string },
  spawner: ChildProcessSpawner.ChildProcessSpawner["Service"],
) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    return yield* SessionManager.make.pipe(
      Effect.provideService(
        DesktopEnvironment.DesktopEnvironment,
        DesktopEnvironment.DesktopEnvironment.of({
          path,
          platform: "linux",
          homeDirectory: input.home,
        } as unknown as DesktopEnvironment.DesktopEnvironment["Service"]),
      ),
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
      Effect.provideService(HostProcess.Platform, "linux"),
      Effect.provideService(HostProcess.Environment, {
        PATH: "",
        ...(input.prefix === null ? {} : { npm_config_prefix: input.prefix }),
        T3CODE_HOME: "/home/me/.blabs",
        T3CODE_DESKTOP_FLAVOR: "blabs",
        CLAUDE_CONFIG_DIR: "/home/me/.claude-work",
        KEEP_ME: "1",
      }),
    );
  });

it.layer(NodeServices.layer)("SessionManager", (it) => {
  it.effect("runs only allowlisted t3sm commands, without Blabs' environment", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const prefix = yield* fs.makeTempDirectoryScoped();
      const binary = path.join(prefix, "bin", "t3sm");
      yield* fs.makeDirectory(path.dirname(binary), { recursive: true });
      yield* fs.writeFileString(binary, "");
      const { spawned, spawner } = fakeT3sm({
        "--version": { exitCode: 0, stdout: "0.6.0\n" },
        "status --json": {
          exitCode: 10,
          stdout: JSON.stringify({
            version: 2,
            ran: true,
            level: "needs-you",
            items: [],
            pendingImports: { count: 7, source: "plan", at: null },
            watcher: null,
            update: { installed: "0.6.0", available: null },
            t3Code: { running: false, version: null },
          }),
        },
        "plan --json --no-color": { exitCode: 0, stdout: '{"items":[]}' },
        "sync --no-color": { exitCode: 3, stdout: "" },
        "organize --yes --no-color": {
          exitCode: 0,
          stdout: "Another t3sm run is in progress.\n",
        },
      });
      const manager = yield* managerWith({ prefix, home: prefix }, spawner);

      expect(yield* manager.state).toMatchObject({
        kind: "ready",
        version: "0.6.0",
        status: { level: "needs-you", pendingImports: 7, officialAppRunning: false },
      });
      expect(yield* manager.run("plan")).toMatchObject({ kind: "done", plan: { toImport: 0 } });
      expect(yield* manager.run("sync")).toEqual({ kind: "official-app-not-running" });
      expect(yield* manager.run("organize")).toEqual({ kind: "busy" });

      expect(spawned.map((entry) => [entry.command, ...entry.args].join(" "))).toEqual([
        `${binary} --version`,
        `${binary} status --json`,
        `${binary} plan --json --no-color`,
        `${binary} sync --no-color`,
        `${binary} organize --yes --no-color`,
      ]);
      for (const entry of spawned) {
        expect(entry.env).toEqual({ PATH: "", npm_config_prefix: prefix, KEEP_ME: "1" });
      }
    }),
  );

  it.effect("says how to install t3sm when it is nowhere", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const home = yield* fs.makeTempDirectoryScoped();
      const { spawned, spawner } = fakeT3sm({});
      const manager = yield* managerWith({ prefix: null, home }, spawner);
      const notInstalled = {
        kind: "not-installed",
        installCommand: "npm i -g t3code-session-manager",
      };
      expect(yield* manager.state).toEqual(notInstalled);
      expect(yield* manager.run("sync")).toEqual(notInstalled);
      expect(yield* manager.openTerminal("setup")).toEqual(notInstalled);
      expect(spawned).toEqual([]);
    }),
  );
});

it.effect.each([
  ["the Blabs build", { T3CODE_DESKTOP_FLAVOR: "blabs" }, true],
  ["the official build", {}, false],
] as const)("exposes the bridge only in %s", ([_name, env, available]) => {
  const invoke = new Set<string>();
  const sync = new Map<string, DesktopIpc.DesktopIpcSyncListener>();
  return Effect.gen(function* () {
    yield* installSessionManagerIpc();
    const event = { sender: { id: 1 }, returnValue: undefined as unknown };
    sync.get(Channels.SESSION_MANAGER_AVAILABLE_CHANNEL)!(event);
    expect(event.returnValue).toBe(available);
    expect(invoke.has(Channels.SESSION_MANAGER_RUN_CHANNEL)).toBe(available);
  }).pipe(
    Effect.provide(
      Layer.mergeAll(
        DesktopIpc.layerTest({
          removeHandler: (channel) => void invoke.delete(channel),
          handle: (channel) => void invoke.add(channel),
          removeAllListeners: (channel) => void sync.delete(channel),
          on: (channel, listener) => void sync.set(channel, listener),
        }),
        Layer.mock(SessionManager.SessionManager, {}),
        DesktopConfig.layerTest(env),
      ),
    ),
    Effect.scoped,
  );
});
