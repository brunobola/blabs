import type { DesktopSessionManagerBridge, SessionManagerState } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Atom } from "effect/reactivity";
import { markedTextEnglish, type MarkedText } from "@t3tools/client-runtime/errors";
import { msg } from "gt-react";

import { BLABS_APP_NAME, isBlabsDesktop } from "./blabs";

// Fork-only (Blabs). The History import page talks to t3sm through the desktop main process.

export function getSessionManagerBridge(): DesktopSessionManagerBridge | undefined {
  if (typeof window === "undefined" || !isBlabsDesktop) return undefined;
  return window.desktopBridge?.sessionManager;
}

/** Gates the History import page, its settings entry and its search result. */
export const historyImportAvailable = getSessionManagerBridge() !== undefined;

const UNAVAILABLE_MESSAGE = msg`History import is only available in the ${{ app: BLABS_APP_NAME }} desktop app.`;
const LOAD_MESSAGE = msg("Could not ask t3sm for its status.");

class SessionManagerUnavailableError extends Schema.TaggedError<SessionManagerUnavailableError>()(
  "SessionManagerUnavailableError",
  {},
) {
  override get message(): string {
    return markedTextEnglish([UNAVAILABLE_MESSAGE]);
  }
  get i18nMessage(): MarkedText {
    return [UNAVAILABLE_MESSAGE];
  }
}

class SessionManagerLoadError extends Schema.TaggedError<SessionManagerLoadError>()(
  "SessionManagerLoadError",
  { cause: Schema.Defect() },
) {
  override get message(): string {
    return markedTextEnglish([LOAD_MESSAGE]);
  }
  get i18nMessage(): MarkedText {
    return [LOAD_MESSAGE];
  }
}

const loadSessionManagerState = Effect.fn("loadSessionManagerState")(function* () {
  const bridge = getSessionManagerBridge();
  if (!bridge) return yield* new SessionManagerUnavailableError();
  return yield* Effect.tryPromise({
    try: (): Promise<SessionManagerState> => bridge.getState(),
    catch: (cause) => new SessionManagerLoadError({ cause }),
  });
});

export const sessionManagerStateAtom = Atom.make(loadSessionManagerState()).pipe(
  Atom.keepAlive,
  // Status spawns t3sm, so a revisit within a minute reuses the last answer.
  Atom.swr({ staleTime: 60_000, revalidateOnMount: true }),
  Atom.withLabel("desktop:session-manager:state"),
);
