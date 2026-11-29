import { OfficialAppPairingSchema, OfficialAppStatusSchema } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import * as DesktopEnvironment from "../app/DesktopEnvironment.ts";
import * as DesktopIpc from "../ipc/DesktopIpc.ts";
import { makeIpcMethod } from "../ipc/DesktopIpc.ts";
import * as OfficialApp from "./OfficialApp.ts";
import {
  BLABS_APP_NAME,
  OFFICIAL_APP_CREATE_PAIRING_CHANNEL,
  OFFICIAL_APP_DETECT_CHANNEL,
  OFFICIAL_APP_LAUNCH_CHANNEL,
} from "./officialAppChannels.ts";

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

/** Fork-only: registers the official-app IPC in the Blabs build and nowhere else. */
export const installOfficialAppIpc = Effect.fn("desktop.ipc.officialApp.install")(function* () {
  const environment = yield* DesktopEnvironment.DesktopEnvironment;
  if (environment.branding.baseName !== BLABS_APP_NAME) return;
  const ipc = yield* DesktopIpc.DesktopIpc;
  yield* Effect.gen(function* () {
    yield* ipc.handle(detect);
    yield* ipc.handle(launch);
    yield* ipc.handle(createPairing);
  }).pipe(Effect.provide(OfficialApp.layer));
});
