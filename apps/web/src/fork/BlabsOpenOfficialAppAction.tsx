import type { DesktopOfficialAppBridge } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { useState } from "react";

import { Button } from "../components/ui/button";
import { Spinner } from "../components/ui/spinner";
import { stackedThreadToast, toastManager } from "../components/ui/toast";
import { environmentCatalog } from "../connection/catalog";
import type { EnvironmentPresentation } from "../state/environments";
import { useAtomCommand } from "../state/use-atom-command";
import { BLABS_APP_NAME, isBlabsDesktop } from "./blabs";
import { useOfficialAppStatus } from "./BlabsOfficialAppSetup";
import { reachesThisPc } from "./officialApp.logic";

// Fork-only (Blabs). Where an environment on this PC shows as offline because the official
// T3 Code app is closed, offer to open it.

export function BlabsOpenOfficialAppAction({
  environment,
}: {
  readonly environment: EnvironmentPresentation | null;
}) {
  const bridge = window.desktopBridge?.officialApp;
  if (
    !isBlabsDesktop ||
    bridge === undefined ||
    environment === null ||
    !reachesThisPc(environment.entry)
  ) {
    return null;
  }
  return <OpenOfficialApp bridge={bridge} environmentId={environment.environmentId} />;
}

function OpenOfficialApp({
  bridge,
  environmentId,
}: {
  readonly bridge: DesktopOfficialAppBridge;
  readonly environmentId: EnvironmentPresentation["environmentId"];
}) {
  const gt = useGT();
  const [status, setStatus] = useOfficialAppStatus(bridge);
  const [launching, setLaunching] = useState(false);
  const retry = useAtomCommand(environmentCatalog.retryNow, { reportFailure: false });
  if (status?.state !== "not-running") return null;

  const open = async () => {
    setLaunching(true);
    const next = await bridge.launch().catch(() => ({ state: "not-running" as const }));
    setLaunching(false);
    if (next.state === "running") {
      setStatus(next);
      // The saved session is still valid; reconnect now instead of at the next backoff step.
      await retry(environmentId);
      return;
    }
    toastManager.add(
      stackedThreadToast({
        type: "error",
        title: gt("T3 Code did not start"),
        description: gt("Open T3 Code yourself; {app} reconnects once it is running.", {
          app: BLABS_APP_NAME,
        }),
      }),
    );
  };

  return (
    <Button size="xs" variant="ghost" disabled={launching} onClick={() => void open()}>
      {launching ? <Spinner /> : null}
      <T>Open T3 Code</T>
    </Button>
  );
}
