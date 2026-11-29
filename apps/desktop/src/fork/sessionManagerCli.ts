import type {
  SessionManagerAction,
  SessionManagerPlanSummary,
  SessionManagerRunResult,
  SessionManagerStatus,
  SessionManagerTerminalFlow,
} from "@t3tools/contracts";
import { SESSION_MANAGER_INSTALL_COMMAND } from "@t3tools/contracts";

// Fork-only. How Blabs talks to t3sm: the only command lines it runs, the environment they get,
// and how their exit codes and output read. Kept pure so tests need no t3sm.

/**
 * Blabs sets these for itself (DesktopFlavor). t3sm hands its environment to the official `t3`
 * CLI, which would then look for the official server under ~/.blabs instead of ~/.t3.
 */
const STRIPPED_ENV_KEYS: ReadonlySet<string> = new Set([
  "T3CODE_HOME",
  "T3CODE_DESKTOP_FLAVOR",
  "T3CODE_DESKTOP_APP_USER_MODEL_ID",
  "CLAUDE_CONFIG_DIR",
  "ELECTRON_RUN_AS_NODE",
]);

/** Windows variable names are case-insensitive, so match them in upper case. */
export function sessionManagerEnv(env: NodeJS.ProcessEnv): Record<string, string> {
  return Object.fromEntries(
    Object.entries(env).filter(
      (entry): entry is [string, string] =>
        entry[1] !== undefined && !STRIPPED_ENV_KEYS.has(entry[0].toUpperCase()),
    ),
  );
}

export const VERSION_ARGS = ["--version"] as const;
export const STATUS_ARGS = ["status", "--json"] as const;

/** The allowlist: each action is exactly one command line. Nothing from the renderer reaches argv. */
export const ACTION_ARGS: Readonly<Record<SessionManagerAction, readonly string[]>> = {
  plan: ["plan", "--json", "--no-color"],
  syncPreview: ["sync", "--dry-run", "--no-color"],
  // `sync` never asks (the scheduler runs it), so it takes no --yes.
  sync: ["sync", "--no-color"],
  organizePreview: ["organize", "--dry-run", "--no-color"],
  organize: ["organize", "--yes", "--no-color"],
};

export const TERMINAL_FLOW_ARGS: Readonly<Record<SessionManagerTerminalFlow, readonly string[]>> = {
  setup: ["start"],
  watch: ["schedule", "install", "--watch"],
};

const SECOND = 1000;
const MINUTE = 60 * SECOND;
export const VERSION_TIMEOUT_MS = 15 * SECOND;
export const STATUS_TIMEOUT_MS = 30 * SECOND;
/** An import of a large history takes a while; t3sm repairs an interrupted run on its next start. */
export const ACTION_TIMEOUT_MS: Readonly<Record<SessionManagerAction, number>> = {
  plan: 10 * MINUTE,
  syncPreview: 10 * MINUTE,
  sync: 60 * MINUTE,
  organizePreview: 10 * MINUTE,
  organize: 60 * MINUTE,
};

/** t3sm exit codes (t3sm src/ops/errorCodes.ts, src/cli/commands/status.ts). */
const EXIT_T3_NOT_RUNNING = 3;
const EXIT_PARTIAL = 5;
const EXIT_NEEDS_YOU = 10;
/** What a writing t3sm command prints, with exit 0, when another run holds its lock (src/cli/locked.ts). */
const LOCK_BUSY_LINE = "Another t3sm run is in progress.";

const OUTPUT_LIMIT = 16_000;
const DETAIL_LIMIT = 2_000;

export interface ProcessOutcome {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

const ANSI_PATTERN = /\u001b\[[0-?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g;

export function cleanOutput(text: string, limit = OUTPUT_LIMIT): string {
  const clean = text.replace(ANSI_PATTERN, "").replace(/\r\n?/g, "\n").trim();
  return clean.length > limit ? `${clean.slice(0, limit).trimEnd()}\n…` : clean;
}

function failureDetail(outcome: ProcessOutcome): string {
  return cleanOutput(outcome.stderr.trim() || outcome.stdout, DETAIL_LIMIT);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

const stringOrNull = (value: unknown) => (typeof value === "string" ? value : null);
const numberOr = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const EMPTY_STATUS: SessionManagerStatus = {
  ran: false,
  level: null,
  officialAppRunning: null,
  officialAppVersion: null,
  lastSync: null,
  nextSyncAt: null,
  pendingImports: null,
  watcher: "none",
  runInProgress: false,
  lastOrganize: null,
  updateAvailable: null,
  items: [],
};

const STATUS_ITEMS_SHOWN = 20;

/** `t3sm status --json` (its `version: 2` shape), read leniently: a missing field reads as unknown. */
export function parseStatus(stdout: string): SessionManagerStatus | null {
  const raw = parseJsonObject(stdout);
  if (raw === null || typeof raw.ran !== "boolean") return null;
  if (!raw.ran) return EMPTY_STATUS;
  const level = raw.level === "ok" || raw.level === "needs-you" || raw.level === "working";
  const t3Code = isRecord(raw.t3Code) ? raw.t3Code : null;
  const lastSync = isRecord(raw.lastSync) ? raw.lastSync : null;
  const nextSync = isRecord(raw.nextSync) ? raw.nextSync : null;
  const pending = isRecord(raw.pendingImports) ? raw.pendingImports : null;
  const watcher = isRecord(raw.watcher) ? raw.watcher : null;
  const lastOrganize = isRecord(raw.lastOrganize) ? raw.lastOrganize : null;
  const update = isRecord(raw.update) ? raw.update : null;
  const items = Array.isArray(raw.items) ? raw.items.filter(isRecord) : [];
  return {
    ran: true,
    level: level ? (raw.level as SessionManagerStatus["level"]) : null,
    officialAppRunning: typeof t3Code?.running === "boolean" ? t3Code.running : null,
    officialAppVersion: stringOrNull(t3Code?.version),
    lastSync:
      typeof lastSync?.at === "string"
        ? { at: lastSync.at, outcome: stringOrNull(lastSync.outcome) ?? "" }
        : null,
    nextSyncAt: stringOrNull(nextSync?.at),
    pendingImports: typeof pending?.count === "number" ? pending.count : null,
    watcher:
      watcher === null
        ? "none"
        : watcher.running !== true
          ? "stopped"
          : watcher.stale === true
            ? "stale"
            : "running",
    runInProgress: isRecord(raw.runInProgress),
    lastOrganize:
      lastOrganize === null
        ? null
        : { at: stringOrNull(lastOrganize.at), changes: numberOr(lastOrganize.changes, 0) },
    updateAvailable: stringOrNull(update?.available),
    items: items.slice(0, STATUS_ITEMS_SHOWN).flatMap((item) =>
      typeof item.text === "string"
        ? [
            {
              needsYou: item.level === "needs-you",
              text: cleanOutput(item.text, 400),
              command: stringOrNull(item.command),
            },
          ]
        : [],
    ),
  };
}

/** Counts from `t3sm plan --json`. The plan lists every session, so only the counts leave main. */
export function summarizePlan(stdout: string): SessionManagerPlanSummary | null {
  const raw = parseJsonObject(stdout);
  if (raw === null || !Array.isArray(raw.items)) return null;
  const summary = {
    toImport: 0,
    toConvert: 0,
    alreadyInT3: 0,
    skipped: 0,
    projectsToCreate: Array.isArray(raw.projectsToCreate) ? raw.projectsToCreate.length : 0,
    accountsToCreate: Array.isArray(raw.instancesToCreate) ? raw.instancesToCreate.length : 0,
    decisionsPending: Array.isArray(raw.decisionsPending)
      ? raw.decisionsPending.reduce<number>(
          (total, entry) => total + (isRecord(entry) ? numberOr(entry.sessions, 0) : 0),
          0,
        )
      : 0,
    warnings: Array.isArray(raw.warnings) ? raw.warnings.length : 0,
  };
  for (const item of raw.items) {
    const action = isRecord(item) && isRecord(item.action) ? item.action : null;
    if (action?.kind === "import") summary.toImport += 1;
    else if (action?.kind === "convert-import") summary.toConvert += 1;
    else if (action?.kind === "skip" && action.reason === "already-in-t3") summary.alreadyInT3 += 1;
    else summary.skipped += 1;
  }
  return summary;
}

export function interpretRun(
  action: SessionManagerAction,
  outcome: ProcessOutcome,
): SessionManagerRunResult {
  if (outcome.exitCode === EXIT_T3_NOT_RUNNING) return { kind: "official-app-not-running" };
  if (outcome.exitCode === 0 && outcome.stdout.includes(LOCK_BUSY_LINE)) return { kind: "busy" };
  const partial = action === "sync" && outcome.exitCode === EXIT_PARTIAL;
  if (outcome.exitCode !== 0 && !partial) {
    return {
      kind: "failed",
      reason: "exit",
      exitCode: outcome.exitCode,
      detail: failureDetail(outcome),
    };
  }
  if (action === "plan") {
    const plan = summarizePlan(outcome.stdout);
    if (plan === null) {
      return { kind: "failed", reason: "output", exitCode: 0, detail: failureDetail(outcome) };
    }
    return { kind: "done", action, partial: false, output: "", plan };
  }
  const output = cleanOutput([outcome.stdout, partial ? outcome.stderr : ""].join("\n"));
  return { kind: "done", action, partial, output, plan: null };
}

/** `status --json` exits 10 when something needs the user; that is a status, not an error. */
export function isStatusExit(exitCode: number): boolean {
  return exitCode === 0 || exitCode === EXIT_NEEDS_YOU;
}

export function notInstalled() {
  return { kind: "not-installed", installCommand: SESSION_MANAGER_INSTALL_COMMAND } as const;
}

/** npm's global bin folders, for an app started without the user's shell PATH. */
export function globalInstallCandidates(input: {
  readonly platform: NodeJS.Platform;
  readonly env: NodeJS.ProcessEnv;
  readonly homeDirectory: string;
  readonly join: (...parts: string[]) => string;
}): string[] {
  const { env, join } = input;
  const prefix = env.npm_config_prefix ?? env.NPM_CONFIG_PREFIX;
  if (input.platform === "win32") {
    return [
      ...(prefix ? [join(prefix, "t3sm.cmd")] : []),
      ...(env.APPDATA ? [join(env.APPDATA, "npm", "t3sm.cmd")] : []),
    ];
  }
  return [
    ...(prefix ? [join(prefix, "bin", "t3sm")] : []),
    join(input.homeDirectory, ".npm-global", "bin", "t3sm"),
    join(input.homeDirectory, ".local", "bin", "t3sm"),
    "/opt/homebrew/bin/t3sm",
    "/usr/local/bin/t3sm",
  ];
}

export interface TerminalLaunch {
  readonly command: string;
  readonly args: readonly string[];
  readonly shell: boolean;
}

/** Inside double quotes cmd.exe still expands `%` and ends the string at `"`. */
const UNSAFE_WINDOWS_PATH = /["%\r\n]/;

/**
 * A new console window running t3sm. On Windows `start` opens it in the user's default terminal
 * (Windows Terminal on Windows 11) and it inherits this launcher's environment, so the variables
 * stripped above stay stripped there too; `wt.exe` would hand the tab to an already-running
 * Windows Terminal with that process's environment instead.
 */
export function terminalLaunch(input: {
  readonly platform: NodeJS.Platform;
  readonly binary: string;
  readonly args: readonly string[];
  readonly linuxTerminal: string | null;
}): TerminalLaunch | null {
  if (input.platform === "win32") {
    if (UNSAFE_WINDOWS_PATH.test(input.binary)) return null;
    // `/s` strips the outer quotes, leaving `"<binary>" <args>`; the args are fixed words.
    return {
      command: `start "t3sm" cmd.exe /d /s /k ""${input.binary}" ${input.args.join(" ")}"`,
      args: [],
      shell: true,
    };
  }
  if (input.platform === "linux" && input.linuxTerminal !== null) {
    return {
      command: input.linuxTerminal,
      args: ["-e", input.binary, ...input.args],
      shell: false,
    };
  }
  return null;
}
