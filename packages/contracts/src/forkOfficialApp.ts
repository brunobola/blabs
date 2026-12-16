import * as Schema from "effect/Schema";

import { EnvironmentId } from "./baseSchemas.ts";
import type { ContextMenuItem, ContextMenuSource } from "./ipc.ts";

// Fork-only (Blabs). The official T3 Code app on this PC, whose server Blabs uses as a remote.

export const OfficialAppStatusSchema = Schema.Union([
  Schema.Struct({
    state: Schema.Literal("running"),
    /** Always a loopback origin, such as `http://127.0.0.1:3773`. */
    origin: Schema.String,
    environmentId: EnvironmentId,
    serverVersion: Schema.String,
  }),
  Schema.Struct({ state: Schema.Literal("not-running") }),
  Schema.Struct({ state: Schema.Literal("not-installed") }),
]);
export type OfficialAppStatus = typeof OfficialAppStatusSchema.Type;

export const OfficialAppPairingSchema = Schema.Union([
  Schema.Struct({
    state: Schema.Literal("issued"),
    /** The loopback origin the credential pairs with. */
    host: Schema.String,
    /** One-time pairing credential; only the normal pairing flow may read it. */
    credential: Schema.String,
    environmentId: EnvironmentId,
  }),
  Schema.Struct({ state: Schema.Literal("not-running") }),
  Schema.Struct({ state: Schema.Literal("cli-missing") }),
  Schema.Struct({ state: Schema.Literal("failed") }),
]);
export type OfficialAppPairing = typeof OfficialAppPairingSchema.Type;

export const OfficialAppThemeTrashSchema = Schema.Union([
  Schema.Struct({ state: Schema.Literal("trashed") }),
  Schema.Struct({ state: Schema.Literal("not-found") }),
  Schema.Struct({ state: Schema.Literal("failed") }),
]);
export type OfficialAppThemeTrash = typeof OfficialAppThemeTrashSchema.Type;

export interface DesktopOfficialAppBridge {
  readonly detect: () => Promise<OfficialAppStatus>;
  /** Starts the official app and waits a bounded time for its server. */
  readonly launch: () => Promise<OfficialAppStatus>;
  /** Issues a short-lived one-time pairing credential with the official `t3` CLI. */
  readonly createPairing: () => Promise<OfficialAppPairing>;
  /** Ids of the theme files installed in the official app's themes folder on this PC. */
  readonly listInstalledThemes: () => Promise<ReadonlyArray<string>>;
  /** Moves an installed theme's files to the Recycle Bin; its server notices and drops it. */
  readonly trashInstalledTheme: (themeId: string) => Promise<OfficialAppThemeTrash>;
}

/** Main's own text editing menu (spelling, links, Cut, Copy, Paste), drawn by the in-app menu. */
export interface ForkEditMenuRequest {
  readonly requestId: number;
  readonly items: ReadonlyArray<ContextMenuItem>;
  readonly source: ContextMenuSource;
}

export interface DesktopForkEditMenuBridge {
  /** While on, main hands this window's text editing menu to `onShow` instead of drawing it. */
  readonly setEnabled: (enabled: boolean) => void;
  readonly onShow: (listener: (request: ForkEditMenuRequest) => void) => () => void;
  readonly choose: (requestId: number, itemId: string | null) => void;
}
