import type {
  SessionManagerAction,
  SessionManagerPlanSummary,
  SessionManagerRunResult,
  SessionManagerStatus,
  SessionManagerTerminalFlow,
} from "@t3tools/contracts";
import { CheckIcon, CopyIcon, TerminalIcon, TriangleAlertIcon } from "lucide-react";
import { T, useGT, Var } from "gt-react";
import { useState } from "react";

import {
  SettingsPageContainer,
  SettingsRow,
  SettingsSection,
} from "../components/settings/settingsLayout";
import { Alert, AlertDescription, AlertTitle } from "../components/ui/alert";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "../components/ui/alert-dialog";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { DialogPanel } from "../components/ui/dialog";
import { RefreshIcon } from "../components/ui/refresh-icon";
import { Spinner } from "../components/ui/spinner";
import { toastManager } from "../components/ui/toast";
import { useClientSettings } from "../hooks/useSettings";
import { useCopyToClipboard } from "../hooks/useCopyToClipboard";
import { useEnvironmentQuery } from "../state/query";
import { formatFullTimestamp } from "../timestampFormat";
import { BLABS_APP_NAME } from "./blabs";
import { getSessionManagerBridge, sessionManagerStateAtom } from "./historyImport";

// Fork-only (Blabs). Settings → History import: t3sm's status and its main actions.

type ConfirmKind = "sync" | "organize";
const PREVIEW_OF: Record<ConfirmKind, SessionManagerAction> = {
  sync: "syncPreview",
  organize: "organizePreview",
};

export function HistoryImportSettings() {
  const gt = useGT();
  const bridge = getSessionManagerBridge();
  const query = useEnvironmentQuery(bridge ? sessionManagerStateAtom : null);
  const [running, setRunning] = useState<SessionManagerAction | null>(null);
  const [planResult, setPlanResult] = useState<SessionManagerRunResult | null>(null);
  const [lastResult, setLastResult] = useState<SessionManagerRunResult | null>(null);
  const [confirm, setConfirm] = useState<ConfirmKind | null>(null);
  const [preview, setPreview] = useState<SessionManagerRunResult | null>(null);

  if (!bridge) {
    return (
      <SettingsPageContainer>
        <Alert variant="info">
          <AlertDescription>
            {gt("History import is only available in the {app} desktop app.", {
              app: BLABS_APP_NAME,
            })}
          </AlertDescription>
        </Alert>
      </SettingsPageContainer>
    );
  }

  const run = async (action: SessionManagerAction) => {
    setRunning(action);
    const result = await bridge.run(action).catch((error: unknown): SessionManagerRunResult => ({
      kind: "failed",
      reason: "spawn",
      exitCode: null,
      detail: error instanceof Error ? error.message : String(error),
    }));
    setRunning(null);
    return result;
  };

  const previewImport = async () => {
    setPlanResult(await run("plan"));
  };

  const openConfirm = async (kind: ConfirmKind) => {
    setConfirm(kind);
    setPreview(null);
    setPreview(await run(PREVIEW_OF[kind]));
  };

  const apply = async (kind: ConfirmKind) => {
    setConfirm(null);
    setLastResult(await run(kind));
    query.refresh();
  };

  const openTerminal = async (flow: SessionManagerTerminalFlow) => {
    const result = await bridge.openTerminal(flow).catch(() => null);
    if (result?.kind === "opened") {
      toastManager.add({
        type: "success",
        title: gt("t3sm opened in a terminal window"),
        description: gt("Come back and refresh this page when it is done."),
      });
    } else if (result?.kind === "unsupported") {
      toastManager.add({
        type: "info",
        title: gt("Open a terminal and run {command}", { command: result.command }),
      });
    } else if (result?.kind === "not-installed") {
      query.refresh();
    } else {
      toastManager.add({
        type: "error",
        title: gt("Could not open a terminal"),
        ...(result?.kind === "failed" ? { description: result.detail } : {}),
      });
    }
  };

  const state = query.data;
  const busy = running !== null;
  const refreshButton = (
    <Button size="sm" variant="outline" disabled={query.isPending} onClick={() => query.refresh()}>
      <RefreshIcon refreshing={query.isPending} />
      <T>Refresh</T>
    </Button>
  );

  return (
    <SettingsPageContainer>
      <p className="px-3 text-sm text-pretty text-muted-foreground sm:px-4">
        <T>
          t3sm brings your Claude Code, Codex, Pi and OpenCode sessions into T3 Code, whatever their
          age, each under the account it ran with. The import offered during T3 Code&apos;s
          onboarding only covers the last 30 days and fewer sources. Blabs runs t3sm against the
          official T3 Code app, whose server both apps share.
        </T>
      </p>

      <SettingsSection id="history-import" title={gt("Status")} headerAction={refreshButton}>
        {state === null ? (
          query.error ? (
            <div className="p-3 sm:p-4">
              <Alert variant="error">
                <AlertDescription>{query.error}</AlertDescription>
              </Alert>
            </div>
          ) : (
            <SettingsRow title={gt("Asking t3sm…")} control={<Spinner size="sm" tone="muted" />} />
          )
        ) : state.kind === "not-installed" ? (
          <NotInstalledRow installCommand={state.installCommand} />
        ) : state.kind === "failed" ? (
          <div className="p-3 sm:p-4">
            <Alert variant="error">
              <AlertTitle>
                <T>t3sm did not answer</T>
              </AlertTitle>
              <AlertDescription>
                <pre className="font-mono text-xs whitespace-pre-wrap">{state.detail}</pre>
              </AlertDescription>
            </Alert>
          </div>
        ) : (
          <StatusRows version={state.version} status={state.status} onOpenTerminal={openTerminal} />
        )}
      </SettingsSection>

      {state?.kind === "ready" ? (
        <SettingsSection title={gt("Import")}>
          <SettingsRow
            title={gt("Preview import")}
            description={gt("Counts what t3sm would bring in. Nothing changes in T3 Code.")}
            control={
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void previewImport()}
              >
                {running === "plan" ? <Spinner size="sm" tone="muted" /> : null}
                <T>Preview</T>
              </Button>
            }
          >
            {planResult ? <RunResult result={planResult} /> : null}
          </SettingsRow>
          <SettingsRow
            title={gt("Import now")}
            description={gt(
              "Imports the sessions that are new since the last sync. For the first import of a large history, use Guided setup.",
            )}
            control={
              <Button size="sm" disabled={busy} onClick={() => void openConfirm("sync")}>
                {running === "sync" ? <Spinner size="sm" tone="muted" /> : null}
                <T>Import now…</T>
              </Button>
            }
          />
          <SettingsRow
            title={gt("Organize")}
            description={gt(
              "Tidies the imported history: archives automated chats, gives readable titles and pins recent projects. You see the changes first.",
            )}
            control={
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void openConfirm("organize")}
              >
                {running === "organize" ? <Spinner size="sm" tone="muted" /> : null}
                <T>Organize…</T>
              </Button>
            }
          />
          <SettingsRow
            title={gt("Guided setup")}
            description={gt(
              "Opens t3sm's step-by-step setup in a terminal window: accounts, your decisions, a pilot project and the first full import.",
            )}
            control={
              <Button size="sm" variant="outline" onClick={() => void openTerminal("setup")}>
                <TerminalIcon />
                <T>Guided setup…</T>
              </Button>
            }
          />
          {lastResult ? (
            <div className="p-3 sm:p-4">
              <RunResult result={lastResult} />
            </div>
          ) : null}
        </SettingsSection>
      ) : null}

      <AlertDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
      >
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "organize" ? (
                <T>Organize the imported history?</T>
              ) : (
                <T>Import new sessions now?</T>
              )}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "organize" ? (
                <T>
                  t3sm changes how imported threads look in T3 Code: titles, archived and pinned
                  threads. Your sessions themselves are not touched. Undo with t3sm organize --undo.
                </T>
              ) : (
                <T>
                  t3sm asks the official T3 Code app to import these sessions with its own importer.
                  Every change is written to t3sm&apos;s journal first and can be undone with t3sm
                  rollback.
                </T>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <DialogPanel>
            {preview === null ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner size="sm" tone="muted" />
                <T>Checking what would change…</T>
              </div>
            ) : (
              <RunResult result={preview} />
            )}
          </DialogPanel>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" />}>
              <T>Cancel</T>
            </AlertDialogClose>
            <Button
              disabled={preview?.kind !== "done" || busy}
              onClick={() => {
                if (confirm !== null) void apply(confirm);
              }}
            >
              {confirm === "organize" ? <T>Apply changes</T> : <T>Import</T>}
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </SettingsPageContainer>
  );
}

function NotInstalledRow({ installCommand }: { readonly installCommand: string }) {
  const gt = useGT();
  const { copyToClipboard, isCopied } = useCopyToClipboard();
  return (
    <SettingsRow
      title={gt("t3sm is not installed")}
      description={gt("Install it once with npm (Node.js 22.18 or newer), then refresh this page.")}
      status={<code className="font-mono text-foreground">{installCommand}</code>}
      control={
        <Button size="sm" variant="outline" onClick={() => copyToClipboard(installCommand)}>
          {isCopied ? <CheckIcon /> : <CopyIcon />}
          {isCopied ? <T>Copied</T> : <T>Copy command</T>}
        </Button>
      }
    />
  );
}

function StatusRows({
  version,
  status,
  onOpenTerminal,
}: {
  readonly version: string;
  readonly status: SessionManagerStatus;
  readonly onOpenTerminal: (flow: SessionManagerTerminalFlow) => Promise<void>;
}) {
  const gt = useGT();
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const officialApp =
    status.officialAppRunning === true ? (
      <Badge variant="success">
        <T>Running</T>
      </Badge>
    ) : status.officialAppRunning === false ? (
      <Badge variant="warning">
        <T>Not running</T>
      </Badge>
    ) : (
      <Badge variant="outline">
        <T>Unknown</T>
      </Badge>
    );
  const watcherText =
    status.watcher === "running"
      ? gt("The background watcher is running and imports new sessions as you work.")
      : status.watcher === "stale"
        ? gt("The background watcher runs an older t3sm and needs a restart.")
        : status.watcher === "stopped"
          ? gt("The background watcher is not running.")
          : gt("Not set up. A background watcher can import new sessions as you work.");

  return (
    <>
      <SettingsRow
        title={gt("Installed")}
        description={
          version
            ? gt("t3sm {version}", { version })
            : gt("t3sm is installed, but did not report its version.")
        }
        status={
          status.updateAvailable
            ? gt("{version} is available. Run t3sm update in a terminal.", {
                version: status.updateAvailable,
              })
            : undefined
        }
      />
      <SettingsRow
        title={gt("Official T3 Code app")}
        description={
          status.officialAppRunning === false
            ? gt(
                "Open T3 Code to import. t3sm works through its server, and Blabs has none of its own.",
              )
            : status.officialAppRunning === true
              ? status.officialAppVersion
                ? gt("Version {version}. Imports go to its server, which Blabs shares.", {
                    version: status.officialAppVersion,
                  })
                : gt("Imports go to its server, which Blabs shares.")
              : gt("Known once t3sm has run on this machine.")
        }
        control={officialApp}
      />
      {status.ran ? (
        <SettingsRow
          title={gt("Last sync")}
          description={
            status.lastSync
              ? gt("{time} ({outcome})", {
                  time: formatFullTimestamp(status.lastSync.at, timestampFormat),
                  outcome: status.lastSync.outcome,
                })
              : gt("Never")
          }
          status={
            status.pendingImports !== null && status.pendingImports > 0
              ? gt(
                  "{count, plural, one {{count} session waits to be imported} other {{count} sessions wait to be imported}}",
                  { count: status.pendingImports },
                )
              : undefined
          }
        />
      ) : (
        <SettingsRow
          title={gt("Not set up yet")}
          description={gt("t3sm has not run on this machine. Start with Guided setup.")}
        />
      )}
      <SettingsRow
        title={gt("Automatic sync")}
        description={watcherText}
        control={
          <Button size="sm" variant="outline" onClick={() => void onOpenTerminal("watch")}>
            <TerminalIcon />
            <T>Set up automatic sync…</T>
          </Button>
        }
      />
      {status.items.length > 0 ? (
        <SettingsRow title={gt("From t3sm")}>
          <ul className="space-y-2 pb-2">
            {status.items.map((item) => (
              <li key={`${item.text}:${item.command ?? ""}`} className="flex gap-2 text-xs">
                {item.needsYou ? (
                  <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0 text-warning" />
                ) : (
                  <span className="size-3.5 shrink-0" />
                )}
                <span className="min-w-0 text-muted-foreground">
                  {/* t3sm's own text, in English. It may already end with the command. */}
                  {item.command && item.text.endsWith(item.command)
                    ? item.text.slice(0, -item.command.length).trimEnd()
                    : item.text}
                  {item.command ? (
                    <code className="ms-1 font-mono text-foreground">{item.command}</code>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </SettingsRow>
      ) : null}
    </>
  );
}

function PlanCounts({ plan }: { readonly plan: SessionManagerPlanSummary }) {
  const gt = useGT();
  const lines = [
    gt("{count, plural, one {{count} session to import} other {{count} sessions to import}}", {
      count: plan.toImport,
    }),
    gt(
      "{count, plural, one {{count} session to convert from OpenCode} other {{count} sessions to convert from OpenCode}}",
      { count: plan.toConvert },
    ),
    gt(
      "{count, plural, one {{count} session already in T3 Code} other {{count} sessions already in T3 Code}}",
      { count: plan.alreadyInT3 },
    ),
    gt("{count, plural, one {{count} session skipped} other {{count} sessions skipped}}", {
      count: plan.skipped,
    }),
    gt("{count, plural, one {{count} new project} other {{count} new projects}}", {
      count: plan.projectsToCreate,
    }),
    gt("{count, plural, one {{count} new Claude account} other {{count} new Claude accounts}}", {
      count: plan.accountsToCreate,
    }),
  ];
  return (
    <div className="space-y-2 pb-2 text-xs">
      <ul className="grid gap-x-6 gap-y-0.5 text-muted-foreground sm:grid-cols-2">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {plan.decisionsPending > 0 ? (
        <p className="text-warning-foreground">
          {gt(
            "{count, plural, one {{count} session waits for your decision. Guided setup asks.} other {{count} sessions wait for your decision. Guided setup asks.}}",
            { count: plan.decisionsPending },
          )}
        </p>
      ) : null}
    </div>
  );
}

function RunResult({ result }: { readonly result: SessionManagerRunResult }) {
  switch (result.kind) {
    case "done":
      if (result.plan) return <PlanCounts plan={result.plan} />;
      return (
        <div className="space-y-2 pb-2">
          {result.partial ? (
            <Alert variant="warning">
              <AlertDescription>
                <T>Some sessions could not be imported. t3sm lists them below.</T>
              </AlertDescription>
            </Alert>
          ) : null}
          {result.output ? <OutputBlock text={result.output} /> : null}
        </div>
      );
    case "official-app-not-running":
      return (
        <Alert variant="warning">
          <AlertDescription>
            <T>Open the official T3 Code app first. t3sm imports through its server.</T>
          </AlertDescription>
        </Alert>
      );
    case "busy":
      return (
        <Alert variant="info">
          <AlertDescription>
            <T>Another t3sm run is in progress. Nothing was changed. Try again when it ends.</T>
          </AlertDescription>
        </Alert>
      );
    case "not-installed":
      return (
        <Alert variant="warning">
          <AlertDescription>
            <T>t3sm is not installed.</T>
          </AlertDescription>
        </Alert>
      );
    case "failed":
      return (
        <Alert variant="error">
          <AlertTitle>
            {result.reason === "timeout" ? (
              <T>t3sm did not finish in time.</T>
            ) : result.reason === "spawn" ? (
              <T>Could not start t3sm.</T>
            ) : result.reason === "output" ? (
              <T>t3sm answered in an unexpected way.</T>
            ) : (
              <T>
                t3sm stopped with exit code <Var>{result.exitCode}</Var>.
              </T>
            )}
          </AlertTitle>
          {result.detail ? (
            <AlertDescription>
              <OutputBlock text={result.detail} />
            </AlertDescription>
          ) : null}
        </Alert>
      );
  }
}

function OutputBlock({ text }: { readonly text: string }) {
  return (
    <pre className="max-h-64 overflow-auto rounded-md bg-muted/40 p-2 font-mono text-xs whitespace-pre-wrap text-foreground">
      {text}
    </pre>
  );
}
