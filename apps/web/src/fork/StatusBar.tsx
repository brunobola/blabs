import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentConnectionPhase } from "@t3tools/client-runtime/connection";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { useNavigate, useParams } from "@tanstack/react-router";
import { type LimitPace, paceOf } from "@t3tools/shared/usageLimits";
import { formatDuration } from "@t3tools/shared/usageLimitsCopy";
import * as Schema from "effect/Schema";
import { msg, part, plural, useGT, useMessages, type Msg } from "gt-react";
import { BotIcon, FolderTreeIcon, GaugeIcon, GitBranchIcon, HandIcon } from "lucide-react";
import { type MouseEvent, type ReactNode, useEffect } from "react";

import { DiffStatLabel } from "~/components/chat/DiffStatLabel";
import {
  readUsagePagePreferences,
  saveUsagePagePreferences,
} from "~/components/usage/usagePagePreferences";
import { connectionPhaseDotClassName } from "~/components/ConnectionStatusDot";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { toastManager } from "~/components/ui/toast";
import { contextMenuSourceOf } from "~/contextMenuSource";
import { useLocalStorage } from "~/hooks/useLocalStorage";
import { useNowMinute } from "~/hooks/useNowMinute";
import { cn } from "~/lib/utils";
import { readLocalApi } from "~/localApi";
import {
  useProject,
  useQuietThreadShell,
  useQuietThreadShellSelector,
  useServerConfigs,
} from "~/state/entities";
import { useEnvironmentProviders, useEnvironments } from "~/state/environments";
import { useEnvironmentQuery } from "~/state/query";
import { environmentThreadShells } from "~/state/threads";
import { vcsEnvironment } from "~/state/vcs";
import { buildThreadRouteParams, resolveThreadRouteRef } from "~/threadRoutes";
import { isBlabsDesktop } from "./blabs";
import { ProjectSwitcher } from "./ProjectSwitcher";
import {
  agentActivityKey,
  parseAgentActivity,
  parseHiddenItems,
  parseProviderKey,
  STATUS_BAR_ITEM_LABELS,
  STATUS_BAR_ITEMS,
  type StatusBarItem,
  type StatusTone,
  summarizeConnections,
  summarizeUsage,
  summarizeWorkspace,
  threadProviderKey,
  type ThreadTarget,
  type UsageChip,
  worstMachineLevel,
} from "./statusBar.logic";
import "./statusBar.css";

// Fork-only. A thin bar under every page of the app shell, on by default in Blabs.
const ENABLED_KEY = "blabs:status-bar";
const HIDDEN_ITEMS_KEY = "blabs:status-bar-hidden";
const HiddenItems = Schema.Array(Schema.String);
const NO_HIDDEN_ITEMS: ReadonlyArray<string> = [];

export function useStatusBarEnabled() {
  return useLocalStorage(ENABLED_KEY, isBlabsDesktop, Schema.Boolean);
}

const PHASE_LABELS: Record<EnvironmentConnectionPhase, string | Msg> = {
  connected: msg({ context: "server connection state" })`Connected`,
  connecting: msg({ context: "server connection state" })`Connecting`,
  reconnecting: msg({ context: "server connection state" })`Reconnecting`,
  offline: msg({ context: "server connection state" })`Offline`,
  available: msg({ context: "server connection state" })`Available`,
  unsupported: msg({ context: "server connection state" })`Unsupported`,
  error: msg({ context: "server connection state" })`Connection error`,
};

const TONE_TEXT: Record<StatusTone, string> = {
  ok: "",
  idle: "",
  busy: "text-foreground",
  warning: "text-warning",
  error: "text-destructive",
};

const TONE_FILL: Record<StatusTone, string> = {
  ok: "bg-foreground/45",
  idle: "bg-foreground/30",
  busy: "bg-foreground/60",
  warning: "bg-warning",
  error: "bg-destructive",
};

export function StatusBar() {
  const [enabled] = useStatusBarEnabled();
  if (!enabled) return null;
  return <StatusBarContent />;
}

function StatusBarContent() {
  const gt = useGT();
  const m = useMessages();
  const navigate = useNavigate();
  const [, setEnabled] = useStatusBarEnabled();
  const [hiddenList, setHiddenList] = useLocalStorage(
    HIDDEN_ITEMS_KEY,
    NO_HIDDEN_ITEMS,
    HiddenItems,
  );
  const hidden = parseHiddenItems(hiddenList);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the fork stylesheet reads this root attribute to make room for the bar under every page
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.blabsStatusBar = "";
    return () => {
      delete root.dataset.blabsStatusBar;
    };
  }, []);

  const { environments } = useEnvironments();
  const connection = summarizeConnections(environments);
  const connectedIds = new Set(
    environments
      .filter((environment) => environment.connection.phase === "connected")
      .map((environment) => environment.environmentId),
  );
  const activity = parseAgentActivity(
    useAtomValue(environmentThreadShells.quietThreadShellsAtom, agentActivityKey),
  );
  const currentAccount = parseProviderKey(
    useQuietThreadShellSelector(
      resolveThreadRouteRef(useParams({ strict: false })),
      threadProviderKey,
    ),
  );
  const usage = summarizeUsage(useEnvironmentProviders(), connectedIds, currentAccount);
  const serverConfigs = useServerConfigs();
  const machine = worstMachineLevel(
    [...connectedIds].map((environmentId) => serverConfigs.get(environmentId)?.hostPressure),
  );

  const openThread = (target: ThreadTarget | null) => {
    if (target === null) return;
    void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(target) });
  };

  const onContextMenu = async (event: MouseEvent<HTMLElement>) => {
    event.preventDefault();
    const api = readLocalApi();
    if (api === undefined) return;
    const choice = await api.contextMenu.show<StatusBarItem | "hide-bar">(
      [
        ...STATUS_BAR_ITEMS.map((item) => ({
          id: item,
          label: m(STATUS_BAR_ITEM_LABELS[item]),
          checked: !hidden.has(item),
        })),
        { id: "hide-bar", label: gt`Hide status bar`, separatorBefore: true },
      ],
      { x: event.clientX, y: event.clientY },
      contextMenuSourceOf(event),
    );
    if (choice === null) return;
    if (choice === "hide-bar") {
      setEnabled(false);
      return;
    }
    setHiddenList((current) =>
      current.includes(choice) ? current.filter((item) => item !== choice) : [...current, choice],
    );
  };

  const connectionText =
    connection.total === 0
      ? gt`Not connected`
      : connection.total === 1
        ? connection.phase === "connected"
          ? (connection.label ?? "")
          : gt`${{ environment: connection.label ?? "" }} · ${{ state: m(PHASE_LABELS[connection.phase ?? "offline"]) }}`
        : gt`${{ connected: connection.connected }}/${{ total: connection.total }} connected`;
  const connectionTooltip =
    connection.total === 0
      ? gt`No environment is connected. Click to add one.`
      : environments
          .map(
            (environment) =>
              gt`${{ environment: environment.label }}: ${{ state: m(PHASE_LABELS[environment.connection.phase]) }}`,
          )
          .join("\n");

  return (
    <footer
      data-blabs-status-bar-root=""
      aria-label={gt`Status bar`}
      onContextMenu={(event) => void onContextMenu(event)}
      className="fixed inset-x-0 bottom-0 z-40 flex h-6 select-none items-center gap-1 overflow-hidden border-t border-sidebar-border bg-sidebar px-1.5 text-2xs leading-none text-muted-foreground tabular-nums"
    >
      {hidden.has("connection") ? null : (
        <StatusButton
          tooltip={connectionTooltip}
          onClick={() => void navigate({ to: "/settings/connections" })}
        >
          <span
            aria-hidden
            className={cn(
              "size-1.5 shrink-0 rounded-full",
              connection.phase === null
                ? "bg-muted-foreground/40"
                : connectionPhaseDotClassName(connection.phase),
            )}
          />
          <span className="truncate">{connectionText}</span>
        </StatusButton>
      )}
      {hidden.has("projects") ? null : <ProjectSwitcher />}
      {hidden.has("workspace") ? null : <WorkspaceStatus />}
      {hidden.has("agents") ? null : (
        <>
          {activity.needsYou > 0 ? (
            <StatusButton
              tone="warning"
              tooltip={gt`Open the oldest thread waiting for your answer or approval`}
              onClick={() => openThread(activity.nextNeedsYou)}
            >
              <HandIcon aria-hidden className="size-3 shrink-0" />
              {gt`${plural({ count: activity.needsYou }, { one: part`${{ count: activity.needsYou }} needs you`, other: part`${{ count: activity.needsYou }} need you` })}`}
            </StatusButton>
          ) : null}
          {activity.working > 0 ? (
            <StatusButton
              tone="busy"
              tooltip={gt`Open the most recently active working thread`}
              onClick={() => openThread(activity.nextWorking)}
            >
              <BotIcon aria-hidden className="size-3 shrink-0" />
              {gt`${plural({ count: activity.working }, { one: part`${{ count: activity.working }} agent working`, other: part`${{ count: activity.working }} agents working` })}`}
            </StatusButton>
          ) : null}
        </>
      )}
      <span className="min-w-2 flex-1" />
      {hidden.has("machine") || machine === "none" ? null : (
        <StatusButton
          tone={machine === "severe" ? "error" : "warning"}
          tooltip={gt`CPU, memory or disk is under pressure, so agents may slow down.`}
          onClick={() => void navigate({ to: "/settings/diagnostics" })}
        >
          <GaugeIcon aria-hidden className="size-3 shrink-0" />
          {machine === "severe" ? gt`Very high load` : gt`High load`}
        </StatusButton>
      )}
      {hidden.has("usage")
        ? null
        : usage.map((chip) => (
            <UsageChipButton
              key={chip.key}
              chip={chip}
              onClick={() => {
                // Opens on Limits, as the thread details usage rows do.
                saveUsagePagePreferences({ ...readUsagePagePreferences(), metric: "limits" });
                void navigate({ to: "/usage" });
              }}
            />
          ))}
    </footer>
  );
}

// Fork-only. The open thread's branch, worktree and uncommitted changes, so they stay in sight
// while the composer's branch strip is hidden in started threads.
function WorkspaceStatus() {
  const gt = useGT();
  const thread = useQuietThreadShell(resolveThreadRouteRef(useParams({ strict: false })));
  const project = useProject(
    thread ? scopeProjectRef(thread.environmentId, thread.projectId) : null,
  );
  const cwd = thread?.worktreePath ?? project?.workspaceRoot ?? null;
  // Local status only, as the thread details panel reads it: no remote fetch on a timer.
  const status = useEnvironmentQuery(
    thread && cwd
      ? vcsEnvironment.status({
          environmentId: thread.environmentId,
          input: { cwd, includeRemote: false },
        })
      : null,
  );
  if (!thread) return null;
  const workspace = summarizeWorkspace({
    branch: thread.branch,
    worktreePath: thread.worktreePath,
    status: status.data,
  });
  if (!workspace) return null;

  const { branch, worktreeName, changes } = workspace;
  const tooltip = [
    branch ? gt`Branch: ${{ branch }}` : gt`No branch (detached)`,
    thread.worktreePath
      ? gt`Worktree: ${{ path: thread.worktreePath }}`
      : gt`Works in the project folder, not a worktree`,
    changes
      ? gt`Files not committed: ${{ files: changes.files }} (+${{ insertions: changes.insertions }} -${{ deletions: changes.deletions }})`
      : gt`Nothing left to commit`,
    branch ? gt`Click to copy the branch name` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const copyBranch = () => {
    if (!branch) return;
    void navigator.clipboard.writeText(branch).then(
      () => toastManager.add({ type: "success", title: gt`Branch name copied` }),
      () => toastManager.add({ type: "error", title: gt`Could not copy the branch name` }),
    );
  };

  return (
    <StatusButton tooltip={tooltip} onClick={copyBranch}>
      <GitBranchIcon aria-hidden className="size-3 shrink-0" />
      <span className="max-w-48 truncate">{branch ?? gt`detached`}</span>
      {worktreeName ? (
        <>
          <FolderTreeIcon aria-hidden className="ms-1 size-3 shrink-0" />
          <span className="max-w-36 truncate">{worktreeName}</span>
        </>
      ) : null}
      {changes ? (
        <DiffStatLabel
          layout="inline"
          additions={changes.insertions}
          deletions={changes.deletions}
          className="ms-1"
        />
      ) : null}
    </StatusButton>
  );
}

const PACE_LABELS: Record<LimitPace, string | Msg> = {
  ahead: msg({ context: "usage limit pace, after a percentage" })`ahead of pace`,
  on: msg({ context: "usage limit pace, after a percentage" })`on pace`,
  under: msg({ context: "usage limit pace, after a percentage" })`under pace`,
};

function UsageChipButton({ chip, onClick }: { chip: UsageChip; onClick: () => void }) {
  const gt = useGT();
  const m = useMessages();
  const now = Date.parse(`${useNowMinute()}:00Z`);
  const resetIn = (resetsAt: string | null) => {
    const at = resetsAt ? Date.parse(resetsAt) : Number.NaN;
    return at > now ? formatDuration(at - now, m) : null;
  };
  const tooltip = [
    chip.name,
    ...chip.windows.map((window) => {
      const pace = paceOf(window.window, now);
      const reset = resetIn(window.resetsAt);
      return [
        gt`${{ window: window.label }}: ${{ percent: window.left }}% left`,
        pace ? m(PACE_LABELS[pace]) : null,
        reset ? gt`resets in ${{ duration: reset }}` : null,
      ]
        .filter(Boolean)
        .join(" · ");
    }),
  ].join("\n");
  // Low on room, the next reset is what matters, so the chip says it without a hover.
  const chipReset = chip.tone === "ok" ? null : resetIn(chip.resetsAt);
  return (
    <StatusButton
      tone={chip.tone === "ok" ? "idle" : chip.tone}
      tooltip={tooltip}
      onClick={onClick}
    >
      <span className="truncate">{chip.name}</span>
      <span aria-hidden className="h-1 w-8 shrink-0 overflow-hidden rounded-full bg-foreground/12">
        <span
          className={cn("block h-full rounded-full", TONE_FILL[chip.tone])}
          style={{ width: `${chip.left}%` }}
        />
      </span>
      <span>{gt`${{ percent: chip.left }}% left`}</span>
      {chipReset ? (
        <span className="text-muted-foreground">{gt`resets in ${{ duration: chipReset }}`}</span>
      ) : null}
    </StatusButton>
  );
}

function StatusButton({
  children,
  tooltip,
  tone = "idle",
  onClick,
}: {
  children: ReactNode;
  tooltip: string;
  tone?: StatusTone;
  onClick: () => void;
}) {
  return (
    <SharedTooltipTrigger
      side="top"
      label={tooltip}
      className="whitespace-pre-wrap"
      render={
        <button
          type="button"
          onClick={onClick}
          className={cn(
            "inline-flex h-5 min-w-0 shrink-0 items-center gap-1.5 rounded-sm px-1.5 outline-none hover:bg-sidebar-row-hover hover:text-foreground focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring",
            TONE_TEXT[tone],
          )}
        >
          {children}
        </button>
      }
    />
  );
}
