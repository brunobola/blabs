// oxlint-disable effecttsgo/node-builtin-import -- Electron's trashItem is promise-based; the folder helper stays plain.
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";

import {
  OfficialAppPairingSchema,
  OfficialAppStatusSchema,
  OfficialAppThemeTrashSchema,
} from "@t3tools/contracts";
import * as Electron from "electron";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import * as DesktopEnvironment from "../app/DesktopEnvironment.ts";
import * as DesktopIpc from "../ipc/DesktopIpc.ts";
import { makeIpcMethod } from "../ipc/DesktopIpc.ts";
import * as InAppEditMenu from "./inAppEditMenu.ts";
import * as OfficialApp from "./OfficialApp.ts";
import {
  BLABS_APP_NAME,
  OFFICIAL_APP_CREATE_PAIRING_CHANNEL,
  OFFICIAL_APP_DETECT_CHANNEL,
  OFFICIAL_APP_LAUNCH_CHANNEL,
  OFFICIAL_APP_LIST_THEMES_CHANNEL,
  OFFICIAL_APP_TRASH_THEME_CHANNEL,
} from "./officialAppChannels.ts";
import * as OfficialAppThemes from "./officialAppThemes.ts";

const detect = makeIpcMethod({
  channel: OFFICIAL_APP_DETECT_CHANNEL,
  payload: Schema.Void,
  result: OfficialAppStatusSchema,
  handler: Effect.fn("desktop.ipc.officialApp.detect")(function* () {
    return yield* (yield* OfficialApp.OfficialApp).detect;
  }),
});

const launch = makeIpcMethod({
  channel: OFFICIAL_APP_LAUNCH_CHANNEL,
  payload: Schema.Void,
  result: OfficialAppStatusSchema,
  handler: Effect.fn("desktop.ipc.officialApp.launch")(function* () {
    return yield* (yield* OfficialApp.OfficialApp).launch;
  }),
});

const createPairing = makeIpcMethod({
  channel: OFFICIAL_APP_CREATE_PAIRING_CHANNEL,
  payload: Schema.Void,
  result: OfficialAppPairingSchema,
  handler: Effect.fn("desktop.ipc.officialApp.createPairing")(function* () {
    return yield* (yield* OfficialApp.OfficialApp).createPairing;
  }),
});

const officialThemeFolder = Effect.gen(function* () {
  const environment = yield* DesktopEnvironment.DesktopEnvironment;
  return {
    directory: NodePath.join(environment.homeDirectory, ".t3", "userdata", "themes"),
    join: (...parts) => NodePath.join(...parts),
    readDirectory: (directory) => NodeFSP.readdir(directory),
    exists: (file) =>
      NodeFSP.stat(file).then(
        (stat) => stat.isFile(),
        () => false,
      ),
    trash: (file) => Electron.shell.trashItem(file),
  } satisfies OfficialAppThemes.ThemeFolder;
});

const listThemes = makeIpcMethod({
  channel: OFFICIAL_APP_LIST_THEMES_CHANNEL,
  payload: Schema.Void,
  result: Schema.Array(Schema.String),
  handler: Effect.fn("desktop.ipc.officialApp.listThemes")(function* () {
    const folder = yield* officialThemeFolder;
    return yield* Effect.promise(() => OfficialAppThemes.listInstalledThemeIds(folder));
  }),
});

const trashTheme = makeIpcMethod({
  channel: OFFICIAL_APP_TRASH_THEME_CHANNEL,
  payload: Schema.String,
  result: OfficialAppThemeTrashSchema,
  handler: Effect.fn("desktop.ipc.officialApp.trashTheme")(function* (themeId) {
    const folder = yield* officialThemeFolder;
    return yield* Effect.promise(() => OfficialAppThemes.trashInstalledTheme(folder, themeId));
  }),
});

/** Fork-only: registers the official-app IPC in the Blabs build and nowhere else. */
export const installOfficialAppIpc = Effect.fn("desktop.ipc.officialApp.install")(function* () {
  const environment = yield* DesktopEnvironment.DesktopEnvironment;
  if (environment.branding.baseName !== BLABS_APP_NAME) return;
  const ipc = yield* DesktopIpc.DesktopIpc;
  yield* Effect.gen(function* () {
    yield* ipc.handle(detect);
    yield* ipc.handle(launch);
    yield* ipc.handle(createPairing);
    yield* ipc.handle(listThemes);
    yield* ipc.handle(trashTheme);
    yield* ipc.handle(InAppEditMenu.setEnabled);
    yield* ipc.handle(InAppEditMenu.choose);
  }).pipe(Effect.provide(OfficialApp.layer));
});
