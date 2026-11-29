import * as Schema from "effect/Schema";

// Fork-only (Blabs). The desktop bridge to t3sm (npm `t3code-session-manager`), which imports
// agent history into the official T3 Code app's server. Only the Blabs desktop build exposes it.

export const SESSION_MANAGER_INSTALL_COMMAND = "npm i -g t3code-session-manager";

/** What the panel can run. Each maps to one fixed t3sm command line in the desktop main process. */
export const SessionManagerAction = Schema.Literals([
  "plan",
  "syncPreview",
  "sync",
  "organizePreview",
  "organize",
]);
export type SessionManagerAction = typeof SessionManagerAction.Type;

/** Interactive t3sm flows, opened in a terminal window. */
export const SessionManagerTerminalFlow = Schema.Literals(["setup", "watch"]);
export type SessionManagerTerminalFlow = typeof SessionManagerTerminalFlow.Type;

export const SessionManagerStatus = Schema.Struct({
  /** False until t3sm has run once on this machine; the other fields are then empty. */
  ran: Schema.Boolean,
  level: Schema.NullOr(Schema.Literals(["ok", "needs-you", "working"])),
  /** Whether the official T3 Code app (whose server t3sm imports into) is running; null if unknown. */
  officialAppRunning: Schema.NullOr(Schema.Boolean),
  officialAppVersion: Schema.NullOr(Schema.String),
  lastSync: Schema.NullOr(Schema.Struct({ at: Schema.String, outcome: Schema.String })),
  nextSyncAt: Schema.NullOr(Schema.String),
  pendingImports: Schema.NullOr(Schema.Number),
  watcher: Schema.Literals(["running", "stale", "stopped", "none"]),
  runInProgress: Schema.Boolean,
  lastOrganize: Schema.NullOr(
    Schema.Struct({ at: Schema.NullOr(Schema.String), changes: Schema.Number }),
  ),
  updateAvailable: Schema.NullOr(Schema.String),
  /** t3sm's own lines (English), what needs the user first, each with the command that settles it. */
  items: Schema.Array(
    Schema.Struct({
      needsYou: Schema.Boolean,
      text: Schema.String,
      command: Schema.NullOr(Schema.String),
    }),
  ),
});
export type SessionManagerStatus = typeof SessionManagerStatus.Type;

export const SessionManagerState = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("not-installed"), installCommand: Schema.String }),
  Schema.Struct({
    kind: Schema.Literal("ready"),
    version: Schema.String,
    status: SessionManagerStatus,
  }),
  Schema.Struct({ kind: Schema.Literal("failed"), detail: Schema.String }),
]);
export type SessionManagerState = typeof SessionManagerState.Type;

/** Counts from `t3sm plan --json`; the plan itself stays in the main process. */
export const SessionManagerPlanSummary = Schema.Struct({
  toImport: Schema.Number,
  toConvert: Schema.Number,
  alreadyInT3: Schema.Number,
  skipped: Schema.Number,
  projectsToCreate: Schema.Number,
  accountsToCreate: Schema.Number,
  decisionsPending: Schema.Number,
  warnings: Schema.Number,
});
export type SessionManagerPlanSummary = typeof SessionManagerPlanSummary.Type;

export const SessionManagerRunResult = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("done"),
    action: SessionManagerAction,
    /** Some conversations could not be imported (t3sm exit 5); `output` lists them. */
    partial: Schema.Boolean,
    /** t3sm's own summary (English or Portuguese, plain text), trimmed. */
    output: Schema.String,
    plan: Schema.NullOr(SessionManagerPlanSummary),
  }),
  Schema.Struct({ kind: Schema.Literal("official-app-not-running") }),
  /** Another t3sm run holds its lock; nothing was changed. */
  Schema.Struct({ kind: Schema.Literal("busy") }),
  Schema.Struct({ kind: Schema.Literal("not-installed"), installCommand: Schema.String }),
  Schema.Struct({
    kind: Schema.Literal("failed"),
    reason: Schema.Literals(["timeout", "exit", "spawn", "output"]),
    exitCode: Schema.NullOr(Schema.Number),
    detail: Schema.String,
  }),
]);
export type SessionManagerRunResult = typeof SessionManagerRunResult.Type;

export const SessionManagerOpenResult = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("opened") }),
  Schema.Struct({ kind: Schema.Literal("not-installed"), installCommand: Schema.String }),
  /** No terminal could be opened here; run `command` by hand. */
  Schema.Struct({ kind: Schema.Literal("unsupported"), command: Schema.String }),
  Schema.Struct({ kind: Schema.Literal("failed"), detail: Schema.String }),
]);
export type SessionManagerOpenResult = typeof SessionManagerOpenResult.Type;

export interface DesktopSessionManagerBridge {
  getState: () => Promise<SessionManagerState>;
  run: (action: SessionManagerAction) => Promise<SessionManagerRunResult>;
  openTerminal: (flow: SessionManagerTerminalFlow) => Promise<SessionManagerOpenResult>;
}
