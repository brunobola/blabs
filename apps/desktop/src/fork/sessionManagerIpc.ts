import {
  SessionManagerAction,
  SessionManagerOpenResult,
  SessionManagerRunResult,
  SessionManagerState,
  SessionManagerTerminalFlow,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { trimmedString } from "../app/DesktopConfig.ts";
import { resolveDesktopFlavor } from "../app/DesktopFlavor.ts";
import * as DesktopIpc from "../ipc/DesktopIpc.ts";
import * as Channels from "./sessionManagerChannels.ts";
import * as SessionManager from "./SessionManager.ts";

const getState = DesktopIpc.makeIpcMethod({
  channel: Channels.SESSION_MANAGER_GET_STATE_CHANNEL,
  payload: Schema.Void,
  result: SessionManagerState,
  handler: Effect.fn("desktop.ipc.sessionManager.getState")(function* () {
    return yield* (yield* SessionManager.SessionManager).state;
  }),
});

const run = DesktopIpc.makeIpcMethod({
  channel: Channels.SESSION_MANAGER_RUN_CHANNEL,
  payload: SessionManagerAction,
  result: SessionManagerRunResult,
  handler: Effect.fn("desktop.ipc.sessionManager.run")(function* (action) {
    return yield* (yield* SessionManager.SessionManager).run(action);
  }),
});

const openTerminal = DesktopIpc.makeIpcMethod({
  channel: Channels.SESSION_MANAGER_OPEN_TERMINAL_CHANNEL,
  payload: SessionManagerTerminalFlow,
  result: SessionManagerOpenResult,
  handler: Effect.fn("desktop.ipc.sessionManager.openTerminal")(function* (flow) {
    return yield* (yield* SessionManager.SessionManager).openTerminal(flow);
  }),
});

/** The renderer's `sessionManager` bridge exists only in the Blabs build; the official build answers false. */
export const installSessionManagerIpc = Effect.fn("desktop.ipc.sessionManager.install")(
  function* () {
    const ipc = yield* DesktopIpc.DesktopIpc;
    const flavor = yield* trimmedString("T3CODE_DESKTOP_FLAVOR");
    const available = resolveDesktopFlavor(Option.getOrUndefined(flavor))?.id === "blabs";
    yield* ipc.handleSync(
      DesktopIpc.makeSyncIpcMethod({
        channel: Channels.SESSION_MANAGER_AVAILABLE_CHANNEL,
        result: Schema.Boolean,
        handler: () => Effect.succeed(available),
      }),
    );
    if (!available) return;
    yield* ipc.handle(getState);
    yield* ipc.handle(run);
    yield* ipc.handle(openTerminal);
  },
);
