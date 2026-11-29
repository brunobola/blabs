import type {
  SessionManagerAction,
  SessionManagerOpenResult,
  SessionManagerRunResult,
  SessionManagerState,
  SessionManagerTerminalFlow,
} from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import { resolveCommandPath, resolveSpawnCommand } from "@t3tools/shared/shell";
import * as Context from "effect/Context";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Semaphore from "effect/Semaphore";
import * as Stream from "effect/Stream";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import * as DesktopEnvironment from "../app/DesktopEnvironment.ts";
import { makeComponentLogger } from "../app/DesktopObservability.ts";
import * as Cli from "./sessionManagerCli.ts";

// Fork-only (Blabs). Runs t3sm for the "History import" settings page. Blabs has no server of its
// own, so this lives in the desktop main process rather than as a server service.

const { logWarning } = makeComponentLogger("fork-session-manager");

export class SessionManager extends Context.Service<
  SessionManager,
  {
    /** t3sm's version and `status --json`, or why there is none. Read-only. */
    readonly state: Effect.Effect<SessionManagerState>;
    readonly run: (action: SessionManagerAction) => Effect.Effect<SessionManagerRunResult>;
    readonly openTerminal: (
      flow: SessionManagerTerminalFlow,
    ) => Effect.Effect<SessionManagerOpenResult>;
  }
>()("@t3tools/desktop/fork/SessionManager") {}

type Outcome =
  | { readonly kind: "exited"; readonly outcome: Cli.ProcessOutcome }
  | { readonly kind: "timeout" }
  | { readonly kind: "spawn-failed"; readonly detail: string };

const commandLine = (args: readonly string[]) => ["t3sm", ...args].join(" ");

export const make = Effect.gen(function* () {
  const environment = yield* DesktopEnvironment.DesktopEnvironment;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  // The live process.env, read at each call: shell discovery patches PATH after startup.
  const hostEnv = yield* HostProcess.Environment;
  const platform = yield* HostProcess.Platform;
  const withHost = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(
      Effect.provideService(HostProcess.Environment, hostEnv),
      Effect.provideService(HostProcess.Platform, platform),
      Effect.provideService(FileSystem.FileSystem, fs),
      Effect.provideService(Path.Path, path),
    );
  // One writing run at a time from this app; t3sm's own lock covers other callers.
  const actions = yield* Semaphore.make(1);

  const isFile = (target: string) =>
    fs.stat(target).pipe(
      Effect.map((info) => info.type === "File"),
      Effect.orElseSucceed(() => false),
    );

  const locate = Effect.gen(function* () {
    const onPath = yield* withHost(resolveCommandPath("t3sm", { env: hostEnv }));
    if (onPath !== null) return Option.some(onPath);
    for (const candidate of Cli.globalInstallCandidates({
      platform,
      env: hostEnv,
      homeDirectory: environment.homeDirectory,
      join: path.join,
    })) {
      if (yield* isFile(candidate)) return Option.some(candidate);
    }
    return Option.none<string>();
  });

  const collect = (stream: Stream.Stream<Uint8Array, unknown>) =>
    stream.pipe(
      Stream.decodeText(),
      Stream.mkString,
      Effect.orElseSucceed(() => ""),
    );

  const runCli = Effect.fn("SessionManager.runCli")(
    function* (binary: string, args: readonly string[], timeoutMs: number) {
      yield* Effect.annotateCurrentSpan({ command: commandLine(args) });
      const env = Cli.sessionManagerEnv(hostEnv);
      const spawn = yield* withHost(resolveSpawnCommand(binary, args, { env, extendEnv: false }));
      const outcome = yield* Effect.scoped(
        Effect.gen(function* () {
          const handle = yield* spawner.spawn(
            ChildProcess.make(spawn.command, spawn.args, {
              env,
              extendEnv: false,
              shell: spawn.shell,
              stdin: "ignore",
              forceKillAfter: Duration.seconds(5),
            }),
          );
          const [stdout, stderr, exitCode] = yield* Effect.all(
            [collect(handle.stdout), collect(handle.stderr), handle.exitCode],
            { concurrency: "unbounded" },
          );
          return { exitCode: Number(exitCode), stdout, stderr };
        }),
      ).pipe(Effect.timeoutOption(Duration.millis(timeoutMs)));
      return Option.match(outcome, {
        onNone: (): Outcome => ({ kind: "timeout" }),
        onSome: (value): Outcome => ({ kind: "exited", outcome: value }),
      });
    },
    Effect.catch((cause) =>
      Effect.succeed<Outcome>({ kind: "spawn-failed", detail: String(cause) }),
    ),
  );

  const state: SessionManager["Service"]["state"] = Effect.gen(function* () {
    const binary = yield* locate;
    if (Option.isNone(binary)) return Cli.notInstalled();
    const [version, status] = yield* Effect.all(
      [
        runCli(binary.value, Cli.VERSION_ARGS, Cli.VERSION_TIMEOUT_MS),
        runCli(binary.value, Cli.STATUS_ARGS, Cli.STATUS_TIMEOUT_MS),
      ],
      { concurrency: "unbounded" },
    );
    if (status.kind !== "exited") {
      return {
        kind: "failed",
        detail:
          status.kind === "timeout"
            ? `${commandLine(Cli.STATUS_ARGS)}: no answer in ${Cli.STATUS_TIMEOUT_MS / 1000} s`
            : status.detail,
      } as const;
    }
    const parsed = Cli.isStatusExit(status.outcome.exitCode)
      ? Cli.parseStatus(status.outcome.stdout)
      : null;
    if (parsed === null) {
      yield* logWarning("t3sm status could not be read", { exitCode: status.outcome.exitCode });
      return {
        kind: "failed",
        detail: Cli.cleanOutput(status.outcome.stderr || status.outcome.stdout, 2000),
      } as const;
    }
    const versionText =
      version.kind === "exited" && version.outcome.exitCode === 0
        ? Cli.cleanOutput(version.outcome.stdout, 40)
        : "";
    return { kind: "ready", version: versionText, status: parsed } as const;
  }).pipe(Effect.withSpan("SessionManager.state"));

  const run: SessionManager["Service"]["run"] = Effect.fn("SessionManager.run")(function* (
    action: SessionManagerAction,
  ) {
    yield* Effect.annotateCurrentSpan({ action });
    const binary = yield* locate;
    if (Option.isNone(binary)) return Cli.notInstalled();
    const args = Cli.ACTION_ARGS[action];
    const result = yield* runCli(binary.value, args, Cli.ACTION_TIMEOUT_MS[action]);
    switch (result.kind) {
      case "timeout":
        return {
          kind: "failed",
          reason: "timeout",
          exitCode: null,
          detail: `${commandLine(args)}: no answer in ${Cli.ACTION_TIMEOUT_MS[action] / 60_000} min`,
        } as const;
      case "spawn-failed":
        return { kind: "failed", reason: "spawn", exitCode: null, detail: result.detail } as const;
      case "exited":
        return Cli.interpretRun(action, result.outcome);
    }
  }, actions.withPermit);

  const openTerminal: SessionManager["Service"]["openTerminal"] = Effect.fn(
    "SessionManager.openTerminal",
  )(
    function* (flow: SessionManagerTerminalFlow) {
      yield* Effect.annotateCurrentSpan({ flow });
      const binary = yield* locate;
      if (Option.isNone(binary)) return Cli.notInstalled();
      const args = Cli.TERMINAL_FLOW_ARGS[flow];
      const env = Cli.sessionManagerEnv(hostEnv);
      const linuxTerminal =
        platform === "linux"
          ? yield* withHost(resolveCommandPath("x-terminal-emulator", { env }))
          : null;
      const launch = Cli.terminalLaunch({
        platform,
        binary: binary.value,
        args,
        linuxTerminal,
      });
      if (launch === null) return { kind: "unsupported", command: commandLine(args) } as const;
      const command = ChildProcess.make(launch.command, launch.args, {
        env,
        extendEnv: false,
        shell: launch.shell,
        stdin: "ignore",
        stdout: "ignore",
        stderr: "ignore",
        // Windows: `start` returns at once and the window it opens outlives this app.
        detached: platform !== "win32",
      });
      if (launch.shell) {
        const exitCode = yield* spawner.exitCode(command);
        return exitCode === 0
          ? ({ kind: "opened" } as const)
          : ({ kind: "failed", detail: `start exited with ${exitCode}` } as const);
      }
      yield* spawner.spawn(command).pipe(
        Effect.flatMap((handle) => handle.unref),
        Effect.asVoid,
        Effect.scoped,
      );
      return { kind: "opened" } as const;
    },
    Effect.catch((cause) => Effect.succeed({ kind: "failed", detail: String(cause) } as const)),
  );

  return SessionManager.of({ state, run, openTerminal });
});

export const layer = Layer.effect(SessionManager, make);
