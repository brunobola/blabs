import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { DesktopOfficialAppBridge, OfficialAppStatus } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { useEffect, useState } from "react";

import { DESKTOP_DOWNLOAD_URL } from "~/branding";
import { m } from "~/i18n/messages";
import { Button } from "../components/ui/button";
import { EmptyDescription, EmptyHeader, EmptyTitle } from "../components/ui/empty";
import { Spinner } from "../components/ui/spinner";
import { connectPairing } from "../connection/onboarding";
import { useEnvironments } from "../state/environments";
import { useAtomCommand } from "../state/use-atom-command";
import { isBlabsDesktop } from "./blabs";

// Fork-only (Blabs). Blabs has no server of its own; this connects it to the official
// T3 Code app on this PC in one click.

/** The variant of the screen's own "Open Environments" button: secondary beside this block. */
export const blabsSecondaryButtonVariant = isBlabsDesktop ? "outline" : "default";

export function BlabsOfficialAppSetup() {
  const bridge = window.desktopBridge?.officialApp;
  if (!isBlabsDesktop || bridge === undefined) return null;
  return <OfficialAppSetup bridge={bridge} />;
}

/** Asks the desktop host, once per mount, whether the official app is running. */
export function useOfficialAppStatus(bridge: DesktopOfficialAppBridge) {
  const [status, setStatus] = useState<OfficialAppStatus | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reads the official app's state from the desktop host
  useEffect(() => {
    let current = true;
    bridge.detect().then(
      (next) => {
        if (current) setStatus(next);
      },
      () => {
        if (current) setStatus({ state: "not-running" });
      },
    );
    return () => {
      current = false;
    };
  }, [bridge]);
  return [status, setStatus] as const;
}

type Busy = "launching" | "connecting" | null;

export function OfficialAppSetup({ bridge }: { readonly bridge: DesktopOfficialAppBridge }) {
  const gt = useGT();
  const [status, setStatus] = useOfficialAppStatus(bridge);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const connect = useAtomCommand(connectPairing, { reportFailure: false });
  const { environments } = useEnvironments();

  const connectToRunning = async () => {
    setBusy("connecting");
    setError(null);
    try {
      const pairing = await bridge.createPairing();
      switch (pairing.state) {
        case "issued": {
          // The one-time credential goes straight into the normal pairing flow and nowhere else.
          const result = await connect({
            host: pairing.host,
            pairingCode: pairing.credential,
            expectedEnvironmentId: pairing.environmentId,
          });
          if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
            setError(
              thrownErrorMessage(squashAtomCommandFailure(result), m) ??
                gt("Could not connect to T3 Code."),
            );
          }
          return;
        }
        case "not-running":
          setStatus({ state: "not-running" });
          return;
        case "cli-missing":
          setError(
            gt(
              "Could not find the t3 command that comes with T3 Code. In T3 Code, open Settings → Sharing & access and create a pairing link instead.",
            ),
          );
          return;
        case "failed":
          setError(
            gt(
              "T3 Code could not create a pairing link. Try again, or create one in T3 Code under Settings → Sharing & access.",
            ),
          );
          return;
      }
    } catch {
      setError(gt("Could not connect to T3 Code."));
    } finally {
      setBusy(null);
    }
  };

  const openOfficialApp = async () => {
    setBusy("launching");
    setError(null);
    let next: OfficialAppStatus;
    try {
      next = await bridge.launch();
    } catch {
      next = { state: "not-running" };
    }
    setStatus(next);
    if (next.state === "running") {
      await connectToRunning();
      return;
    }
    setBusy(null);
    if (next.state === "not-running") {
      setError(gt("T3 Code did not start in time. Open it yourself, then try again."));
    }
  };

  if (status === null) {
    return (
      <p className="flex items-center gap-2 text-muted-foreground">
        <Spinner size="sm" />
        <T>Looking for T3 Code on this PC…</T>
      </p>
    );
  }
  if (
    status.state === "running" &&
    environments.some((environment) => environment.environmentId === status.environmentId)
  ) {
    return null;
  }

  return (
    <div className="flex w-full flex-col items-center gap-2">
      {status.state === "running" ? (
        <>
          <Button size="sm" disabled={busy !== null} onClick={() => void connectToRunning()}>
            {busy === "connecting" ? <Spinner /> : null}
            <T>Connect to T3 Code on this PC</T>
          </Button>
          <p className="text-xs text-muted-foreground">
            <T>
              Blabs uses the T3 Code app’s server. Revoke access anytime in T3 Code under Settings →
              Sharing & access.
            </T>
          </p>
        </>
      ) : status.state === "not-running" ? (
        <>
          <Button size="sm" disabled={busy !== null} onClick={() => void openOfficialApp()}>
            {busy !== null ? <Spinner /> : null}
            {busy === "launching" ? (
              <T>Opening T3 Code…</T>
            ) : busy === "connecting" ? (
              <T>Connecting…</T>
            ) : (
              <T>Open T3 Code</T>
            )}
          </Button>
          <p className="text-xs text-muted-foreground">
            <T>T3 Code is installed but not open. Blabs connects to it once it starts.</T>
          </p>
        </>
      ) : (
        <p className="text-muted-foreground">
          <T>
            Blabs works with the official T3 Code app. Install T3 Code on this PC, then come back.
          </T>{" "}
          <a
            className="underline underline-offset-2 hover:text-foreground"
            href={DESKTOP_DOWNLOAD_URL}
            target="_blank"
            rel="noreferrer noopener"
          >
            <T>Download T3 Code</T>
          </a>
        </p>
      )}
      {error === null ? null : (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Blabs never runs its own server, so the screen asks to connect instead of saying "off". */
export function BlabsEmptyHeader() {
  if (!isBlabsDesktop) return null;
  return (
    <EmptyHeader>
      <EmptyTitle>
        <T>Connect Blabs to T3 Code</T>
      </EmptyTitle>
      <EmptyDescription>
        <T>Blabs shows the same projects and threads as the T3 Code app on this PC, live.</T>
      </EmptyDescription>
    </EmptyHeader>
  );
}
