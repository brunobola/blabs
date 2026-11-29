import { EnvironmentId, type OfficialAppPairing, type OfficialAppStatus } from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Context from "effect/Context";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import * as DesktopEnvironment from "../app/DesktopEnvironment.ts";
import { makeComponentLogger } from "../app/DesktopObservability.ts";

// Fork-only (Blabs). Blabs has no server of its own: it pairs with the server of the official
// T3 Code app on this PC, whose data lives in ~/.t3.

const { logWarning } = makeComponentLogger("fork-official-app");

const OFFICIAL_HOME_DIRECTORY = ".t3";
/** Shown under Settings → Sharing & access → Authorized clients, where the user can revoke it. */
export const PAIRING_LABEL = "Blabs on this PC";
const PAIRING_TTL = "5m";
const DESCRIPTOR_TIMEOUT = Duration.seconds(2);
const CLI_TIMEOUT = Duration.seconds(30);
const LAUNCH_WAIT = Duration.seconds(30);
const LAUNCH_POLL_FIRST = Duration.millis(250);
const LAUNCH_POLL_MAX = Duration.seconds(2);

// Blabs exports these for itself; the official app and CLI must never inherit them, or they
// would open ~/.blabs instead of ~/.t3 (or run Electron as plain Node).
const BLABS_ONLY_ENV = new Set([
  "T3CODE_HOME",
  "T3CODE_DESKTOP_FLAVOR",
  "T3CODE_DESKTOP_APP_USER_MODEL_ID",
  "ELECTRON_RUN_AS_NODE",
]);

/** The environment for a process of the official app, without anything Blabs set for itself. */
export const sanitizeChildEnv = (env: NodeJS.ProcessEnv): Record<string, string> => {
  const sanitized: Record<string, string> = {};
  for (const [name, value] of Object.entries(env)) {
    // Windows variable names are case-insensitive.
    if (value === undefined || BLABS_ONLY_ENV.has(name.toUpperCase())) continue;
    sanitized[name] = value;
  }
  return sanitized;
};

const LOOPBACK_HOSTNAMES = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** The origin when it names this machine over HTTP(S); anything else is not ours to pair with. */
export const loopbackOrigin = (value: string): Option.Option<string> => {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") &&
      LOOPBACK_HOSTNAMES.has(url.hostname)
      ? Option.some(url.origin)
      : Option.none();
  } catch {
    return Option.none();
  }
};

const RuntimeState = Schema.Struct({ pid: Schema.Int, origin: Schema.String });
const decodeRuntimeState = Schema.decodeUnknownOption(Schema.fromJsonString(RuntimeState));

const EnvironmentDescriptor = Schema.Struct({
  environmentId: EnvironmentId,
  serverVersion: Schema.String,
});

const PairingOutput = Schema.Struct({ credential: Schema.NonEmptyString });
const decodePairingOutput = Schema.decodeUnknownOption(Schema.fromJsonString(PairingOutput));

/** The credential from `t3 auth pairing create --json`, ignoring anything printed around it. */
const parsePairingOutput = (stdout: string): Option.Option<string> => {
  const start = stdout.indexOf("{");
  const end = stdout.lastIndexOf("}");
  if (start < 0 || end < start) return Option.none();
  return decodePairingOutput(stdout.slice(start, end + 1)).pipe(
    Option.map((output) => output.credential),
  );
};

/** The official executables are "T3 Code.exe" and "T3 Code (<channel>).exe"; never Blabs. */
const isOfficialExecutableName = (fileName: string): boolean =>
  /^T3 Code(?: \([A-Za-z]+\))?\.exe$/i.test(fileName);

/** "T3 Code 1.2.3" or "T3 Code (Nightly) 1.2.3", not a fork such as "T3 Code Labs 1.2.3". */
const isOfficialDisplayName = (value: string): boolean =>
  /^T3 Code(?: \([A-Za-z]+\))?(?: \d|$)/.test(value);

const SHIM_MARKER = "Written by T3 Code: runs the desktop app's bundled t3 CLI.";

/**
 * The executable and server entry the official `t3.cmd` launcher runs. Running them directly
 * avoids a shell; the launcher only adds ELECTRON_RUN_AS_NODE.
 */
export const parseWindowsCliShim = (
  content: string,
): Option.Option<{ readonly executable: string; readonly entry: string }> => {
  if (!content.includes(SHIM_MARKER)) return Option.none();
  const match = /^"([^"]+)" "([^"]+)" %\*\r?$/m.exec(content);
  if (match === null) return Option.none();
  const unescape = (value: string) => value.replaceAll("%%", "%");
  return Option.some({ executable: unescape(match[1]!), entry: unescape(match[2]!) });
};

interface RegistryKey {
  readonly key: string;
  readonly values: ReadonlyMap<string, string>;
}

/** Parses `reg query ... /s` output into keys and their string values. */
const parseRegQuery = (output: string): ReadonlyArray<RegistryKey> => {
  const keys: Array<{ key: string; values: Map<string, string> }> = [];
  for (const line of output.split(/\r?\n/)) {
    if (line.startsWith("HKEY_")) {
      keys.push({ key: line.trim(), values: new Map() });
      continue;
    }
    const value = /^ {4}(.+?) {4}REG_(?:SZ|EXPAND_SZ) {4}(.*)$/.exec(line);
    if (value !== null && keys.length > 0) keys.at(-1)!.values.set(value[1]!, value[2]!.trim());
  }
  return keys;
};

const firstQuotedOrPlain = (value: string) => {
  const quoted = /^"([^"]+)"/.exec(value.trim());
  return quoted !== null ? quoted[1]! : value.trim();
};

/** Candidate executables for the official app, from its URL handler and uninstall entries. */
const officialExecutableCandidates = (input: {
  readonly protocolCommand: string | undefined;
  readonly uninstallKeys: ReadonlyArray<RegistryKey>;
  readonly dirname: (path: string) => string;
  readonly join: (...paths: ReadonlyArray<string>) => string;
}): ReadonlyArray<string> => {
  const candidates: Array<string> = [];
  // The official app registers t3code:// on every launch, so this is the one used last.
  if (input.protocolCommand !== undefined)
    candidates.push(firstQuotedOrPlain(input.protocolCommand));
  for (const { values } of input.uninstallKeys) {
    const displayName = values.get("DisplayName");
    if (displayName === undefined || !isOfficialDisplayName(displayName)) continue;
    const icon = values.get("DisplayIcon");
    if (icon !== undefined) candidates.push(firstQuotedOrPlain(icon).replace(/,-?\d+$/, ""));
    const uninstaller = values.get("UninstallString");
    if (uninstaller !== undefined) {
      const path = firstQuotedOrPlain(uninstaller);
      const name = path.slice(input.dirname(path).length + 1).replace(/^Uninstall /, "");
      candidates.push(input.join(input.dirname(path), name));
    }
  }
  return candidates;
};

type CliLaunch = {
  readonly command: string;
  readonly args: ReadonlyArray<string>;
  readonly env: Record<string, string>;
};

export class OfficialApp extends Context.Service<
  OfficialApp,
  {
    readonly detect: Effect.Effect<OfficialAppStatus>;
    /** The official app's executable; never Blabs. Windows only. */
    readonly locateApp: Effect.Effect<Option.Option<string>>;
    /** Starts the official app, then waits a bounded time for its server to answer. */
    readonly launch: Effect.Effect<OfficialAppStatus>;
    /** Issues a one-time pairing credential for the running official server. */
    readonly createPairing: Effect.Effect<OfficialAppPairing>;
  }
>()("@t3tools/desktop/fork/OfficialApp") {}

/**
 * True when `netstat -ano -p TCP` shows `pid` listening on `port`. server-runtime.json is a plain
 * file, so this keeps a stale or forged one from sending the pairing code to another process.
 */
export const listenerBelongsToPid = (netstat: string, port: number, pid: number): boolean =>
  netstat.split(/\r?\n/).some((line) => {
    const columns = line.trim().split(/\s+/);
    if (columns.length < 5 || columns[0] !== "TCP" || columns[3] !== "LISTENING") return false;
    const local = columns[1] ?? "";
    return local.endsWith(`:${port}`) && Number(columns[4]) === pid;
  });

/** Signal 0 only probes existence; EPERM still means alive. */
const isProcessAliveDefault = (pid: number): boolean => {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && "code" in error && error.code === "EPERM";
  }
};

export const make = Effect.fn("OfficialApp.make")(function* (options?: {
  readonly isProcessAlive?: (pid: number) => boolean;
}) {
  const environment = yield* DesktopEnvironment.DesktopEnvironment;
  const fs = yield* FileSystem.FileSystem;
  const httpClient = yield* HttpClient.HttpClient;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const env = yield* HostProcess.Environment;
  const ownExecutable = yield* HostProcess.ExecutablePath;
  const isProcessAlive = options?.isProcessAlive ?? isProcessAliveDefault;
  const path = environment.path;
  const windows = environment.platform === "win32";
  const officialHome = path.join(environment.homeDirectory, OFFICIAL_HOME_DIRECTORY);
  const runtimePath = path.join(officialHome, "userdata", "server-runtime.json");
  const exists = (target: string) => fs.exists(target).pipe(Effect.orElseSucceed(() => false));

  const runCollect = (launch: CliLaunch) =>
    Effect.scoped(
      Effect.gen(function* () {
        const handle = yield* spawner.spawn(
          ChildProcess.make(launch.command, [...launch.args], {
            stdin: "ignore",
            stderr: "ignore",
            env: launch.env,
            extendEnv: false,
          }),
        );
        const [stdout, exitCode] = yield* Effect.all(
          [handle.stdout.pipe(Stream.decodeText(), Stream.mkString), handle.exitCode],
          { concurrency: "unbounded" },
        );
        return { stdout, exitCode: Number(exitCode) };
      }),
    );

  const listensOnOrigin = (origin: string, pid: number) => {
    const root = env.SystemRoot ?? env.WINDIR;
    const port = Number(new URL(origin).port);
    return runCollect({
      command: root ? `${root}\\System32\\netstat.exe` : "netstat.exe",
      args: ["-ano", "-p", "TCP"],
      env: sanitizeChildEnv(env),
    }).pipe(
      Effect.map(
        (result) => result.exitCode === 0 && listenerBelongsToPid(result.stdout, port, pid),
      ),
      Effect.orElseSucceed(() => false),
    );
  };

  const readRunning = Effect.gen(function* () {
    const raw = yield* fs.readFileString(runtimePath).pipe(Effect.option);
    if (Option.isNone(raw)) return Option.none();
    const state = decodeRuntimeState(raw.value);
    if (Option.isNone(state)) return Option.none();
    const origin = loopbackOrigin(state.value.origin);
    if (Option.isNone(origin) || !isProcessAlive(state.value.pid)) return Option.none();
    if (windows && !(yield* listensOnOrigin(origin.value, state.value.pid))) return Option.none();
    const descriptor = yield* httpClient
      .get(`${origin.value}/.well-known/t3/environment`)
      .pipe(
        Effect.flatMap(HttpClientResponse.filterStatusOk),
        Effect.flatMap(HttpClientResponse.schemaBodyJson(EnvironmentDescriptor)),
        Effect.timeout(DESCRIPTOR_TIMEOUT),
        Effect.option,
      );
    return Option.map(descriptor, (value) => ({
      state: "running" as const,
      origin: origin.value,
      environmentId: value.environmentId,
      serverVersion: value.serverVersion,
    }));
  }).pipe(Effect.withSpan("OfficialApp.readRunning"));

  const regQuery = (args: ReadonlyArray<string>) => {
    const root = env.SystemRoot ?? env.WINDIR;
    return runCollect({
      command: root ? `${root}\\System32\\reg.exe` : "reg.exe",
      args: ["query", ...args],
      env: sanitizeChildEnv(env),
    }).pipe(
      Effect.map((result) => (result.exitCode === 0 ? result.stdout : "")),
      Effect.orElseSucceed(() => ""),
    );
  };

  const sameFile = (left: string, right: string) =>
    windows ? left.toLowerCase() === right.toLowerCase() : left === right;

  const locateApp: OfficialApp["Service"]["locateApp"] = Effect.gen(function* () {
    if (!windows) return Option.none<string>();
    const protocolCommand = parseRegQuery(
      yield* regQuery(["HKCU\\Software\\Classes\\t3code\\shell\\open\\command", "/ve"]),
    )[0]?.values.get("(Default)");
    const uninstallKeys = parseRegQuery(
      yield* regQuery(["HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall", "/s"]),
    );
    for (const candidate of officialExecutableCandidates({
      protocolCommand,
      uninstallKeys,
      dirname: path.dirname,
      join: path.join,
    })) {
      if (
        path.isAbsolute(candidate) &&
        isOfficialExecutableName(path.basename(candidate)) &&
        !sameFile(candidate, ownExecutable) &&
        (yield* exists(candidate))
      ) {
        return Option.some(candidate);
      }
    }
    return Option.none<string>();
  }).pipe(Effect.withSpan("OfficialApp.locateApp"));

  const detect: OfficialApp["Service"]["detect"] = Effect.gen(function* () {
    const running = yield* readRunning;
    if (Option.isSome(running)) return running.value;
    return Option.isSome(yield* locateApp)
      ? ({ state: "not-running" } as const)
      : ({ state: "not-installed" } as const);
  }).pipe(Effect.withSpan("OfficialApp.detect"));

  const waitForRunning = Effect.gen(function* () {
    let delay = LAUNCH_POLL_FIRST;
    while (true) {
      const running = yield* readRunning;
      if (Option.isSome(running)) return running;
      yield* Effect.sleep(delay);
      delay = Duration.min(Duration.times(delay, 2), LAUNCH_POLL_MAX);
    }
  }).pipe(
    Effect.timeoutOrElse({
      duration: LAUNCH_WAIT,
      orElse: () => Effect.succeedNone,
    }),
  );

  const launch: OfficialApp["Service"]["launch"] = Effect.gen(function* () {
    const running = yield* readRunning;
    if (Option.isSome(running)) return running.value;
    const executable = yield* locateApp;
    if (Option.isNone(executable)) return { state: "not-installed" } as const;
    const started = yield* Effect.scoped(
      spawner
        .spawn(
          ChildProcess.make(executable.value, [], {
            cwd: path.dirname(executable.value),
            detached: true,
            stdin: "ignore",
            stdout: "ignore",
            stderr: "ignore",
            env: sanitizeChildEnv(env),
            extendEnv: false,
          }),
        )
        // Unreferenced, the app outlives this scope and Blabs.
        .pipe(Effect.flatMap((handle) => handle.unref)),
    ).pipe(
      Effect.as(true),
      Effect.catch(() => logWarning("could not start the official app").pipe(Effect.as(false))),
    );
    if (!started) return { state: "not-running" } as const;
    const ready = yield* waitForRunning;
    return Option.isSome(ready) ? ready.value : ({ state: "not-running" } as const);
  }).pipe(Effect.withSpan("OfficialApp.launch"));

  const cliArgs = [
    "auth",
    "pairing",
    "create",
    "--json",
    "--ttl",
    PAIRING_TTL,
    "--label",
    PAIRING_LABEL,
    // Explicit, so the credential is always for the server that detect found.
    "--base-dir",
    officialHome,
  ];

  const resolveCli = Effect.gen(function* () {
    const sanitized = sanitizeChildEnv(env);
    const pathEntries = (env.PATH ?? env.Path ?? "")
      .split(windows ? ";" : ":")
      .filter((entry) => entry.length > 0);
    if (!windows) {
      for (const candidate of [
        path.join(officialHome, "bin", "t3"),
        ...pathEntries.map((entry) => path.join(entry, "t3")),
      ]) {
        if (yield* exists(candidate)) {
          return Option.some<CliLaunch>({ command: candidate, args: cliArgs, env: sanitized });
        }
      }
      return Option.none<CliLaunch>();
    }
    // A .cmd needs cmd.exe; the official launcher is read instead so no shell parses anything.
    for (const candidate of [
      path.join(officialHome, "bin", "t3.cmd"),
      ...pathEntries.map((entry) => path.join(entry, "t3.cmd")),
    ]) {
      const content = yield* fs.readFileString(candidate).pipe(Effect.option);
      const shim = Option.flatMap(content, parseWindowsCliShim);
      if (
        Option.isSome(shim) &&
        isOfficialExecutableName(path.basename(shim.value.executable)) &&
        (yield* exists(shim.value.executable))
      ) {
        return Option.some<CliLaunch>({
          command: shim.value.executable,
          args: [shim.value.entry, ...cliArgs],
          env: { ...sanitized, ELECTRON_RUN_AS_NODE: "1" },
        });
      }
    }
    return Option.none<CliLaunch>();
  });

  const createPairing: OfficialApp["Service"]["createPairing"] = Effect.gen(function* () {
    const running = yield* readRunning;
    if (Option.isNone(running)) return { state: "not-running" } as const;
    const cli = yield* resolveCli;
    if (Option.isNone(cli)) return { state: "cli-missing" } as const;
    // The output holds the credential: it is parsed here and never logged.
    const result = yield* runCollect(cli.value).pipe(Effect.timeout(CLI_TIMEOUT), Effect.option);
    if (Option.isNone(result) || result.value.exitCode !== 0) {
      yield* logWarning("t3 auth pairing create failed", {
        exitCode: Option.isSome(result) ? result.value.exitCode : null,
      });
      return { state: "failed" } as const;
    }
    const credential = parsePairingOutput(result.value.stdout);
    if (Option.isNone(credential)) {
      yield* logWarning("t3 auth pairing create printed no credential");
      return { state: "failed" } as const;
    }
    return {
      state: "issued" as const,
      host: running.value.origin,
      credential: credential.value,
      environmentId: running.value.environmentId,
    };
  }).pipe(Effect.withSpan("OfficialApp.createPairing"));

  return OfficialApp.of({ detect, locateApp, launch, createPairing });
});

export const layer = Layer.effect(OfficialApp, make());
