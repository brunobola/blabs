import type { EnvironmentConnectionPhase } from "@t3tools/client-runtime/connection";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { resolveProviderInstanceDisplayName } from "@t3tools/client-runtime/state/provider-instance-display";
import {
  type EnvironmentId,
  type HostPressure,
  type HostPressureLevel,
  isListedThreadLineage,
  type ServerProvider,
  type ServerProviderUsageWindow,
  worstHostPressureLevel,
} from "@t3tools/contracts";
import { providersWithLimits, remainingPercent } from "@t3tools/shared/usageLimits";
import { msg, type Msg } from "gt-react";

import { resolveThreadListStatus } from "@t3tools/client-runtime/state/thread-status";

// Fork-only. Everything here reads state the server already pushes; nothing polls.

export const STATUS_BAR_ITEMS = ["connection", "workspace", "agents", "usage", "machine"] as const;
export type StatusBarItem = (typeof STATUS_BAR_ITEMS)[number];

export const STATUS_BAR_ITEM_LABELS: Record<StatusBarItem, string | Msg> = {
  connection: msg({ context: "status bar item: server connection" })`Connection`,
  workspace: msg({
    context: "status bar item: the open thread's git branch and worktree",
  })`Branch and worktree`,
  agents: msg({ context: "status bar item: running agents" })`Agents`,
  usage: msg({ context: "status bar item: provider usage limits" })`Usage left`,
  machine: msg({ context: "status bar item: CPU and memory pressure" })`Machine load`,
};

export type StatusTone = "ok" | "busy" | "warning" | "error" | "idle";

const PHASE_RANK: Record<EnvironmentConnectionPhase, number> = {
  error: 0,
  reconnecting: 1,
  connecting: 2,
  offline: 3,
  unsupported: 4,
  available: 5,
  connected: 6,
};

export interface ConnectionSummary {
  readonly total: number;
  readonly connected: number;
  /** The least healthy phase, which the dot shows. */
  readonly phase: EnvironmentConnectionPhase | null;
  /** The label of the only environment, or of the least healthy one. */
  readonly label: string | null;
}

export function summarizeConnections(
  environments: ReadonlyArray<{
    readonly label: string;
    readonly connection: { readonly phase: EnvironmentConnectionPhase };
  }>,
): ConnectionSummary {
  let worst: (typeof environments)[number] | null = null;
  let connected = 0;
  for (const environment of environments) {
    if (environment.connection.phase === "connected") connected += 1;
    if (
      worst === null ||
      PHASE_RANK[environment.connection.phase] < PHASE_RANK[worst.connection.phase]
    ) {
      worst = environment;
    }
  }
  return {
    total: environments.length,
    connected,
    phase: worst?.connection.phase ?? null,
    label: worst?.label ?? null,
  };
}

export interface ThreadTarget {
  readonly environmentId: EnvironmentId;
  readonly threadId: EnvironmentThreadShell["id"];
}

export interface AgentActivity {
  readonly working: number;
  readonly needsYou: number;
  readonly nextWorking: ThreadTarget | null;
  readonly nextNeedsYou: ThreadTarget | null;
}

const NEEDS_YOU = new Set(["approval", "input", "request"]);
const WORKING = new Set(["working", "preparing"]);

/**
 * Counts the threads the sidebar lists. Subagents and side chats roll their requests up to the
 * parent. Returned as a string so the bar re-renders only when a count or jump target changes.
 */
export function agentActivityKey(threads: ReadonlyArray<EnvironmentThreadShell>): string {
  let working = 0;
  let needsYou = 0;
  let nextWorking: EnvironmentThreadShell | null = null;
  let nextNeedsYou: EnvironmentThreadShell | null = null;
  for (const thread of threads) {
    if (thread.archivedAt !== null || thread.deletedAt !== null) continue;
    if (!isListedThreadLineage(thread.lineage)) continue;
    const status = resolveThreadListStatus(thread);
    if (NEEDS_YOU.has(status)) {
      needsYou += 1;
      if (nextNeedsYou === null || thread.updatedAt < nextNeedsYou.updatedAt) nextNeedsYou = thread;
    } else if (WORKING.has(status)) {
      working += 1;
      if (nextWorking === null || thread.updatedAt > nextWorking.updatedAt) nextWorking = thread;
    }
  }
  const target = (thread: EnvironmentThreadShell | null) =>
    thread === null ? null : { environmentId: thread.environmentId, threadId: thread.id };
  return JSON.stringify({
    working,
    needsYou,
    nextWorking: target(nextWorking),
    nextNeedsYou: target(nextNeedsYou),
  } satisfies AgentActivity);
}

export function parseAgentActivity(key: string): AgentActivity {
  return JSON.parse(key) as AgentActivity;
}

export interface UsageChip {
  readonly key: string;
  readonly name: string;
  /** Room left in the tightest window, 0-100. */
  readonly left: number;
  readonly tone: StatusTone;
  /** When the tightest window resets, if the provider says. */
  readonly resetsAt: string | null;
  readonly windows: ReadonlyArray<UsageChipWindow>;
}

export interface UsageChipWindow {
  readonly label: string;
  readonly left: number;
  readonly resetsAt: string | null;
  /** The provider's window, kept for pace, which depends on the time of day. */
  readonly window: ServerProviderUsageWindow;
}

/** Same thresholds as the thread details usage rows. */
export function usageTone(left: number): StatusTone {
  if (left <= 10) return "error";
  if (left <= 20) return "warning";
  return "ok";
}

const MAX_USAGE_CHIPS = 3;

export function summarizeUsage(
  providersByEnvironment: ReadonlyMap<EnvironmentId, ReadonlyArray<ServerProvider>>,
  connectedEnvironmentIds: ReadonlySet<EnvironmentId>,
): ReadonlyArray<UsageChip> {
  const chips = new Map<string, UsageChip>();
  for (const [environmentId, providers] of providersByEnvironment) {
    if (!connectedEnvironmentIds.has(environmentId)) continue;
    for (const provider of providersWithLimits(providers)) {
      const limits = provider.usageLimits;
      const windows = (limits?.windows ?? []).filter(isShownWindow);
      if (limits === undefined || limits.unavailable !== undefined || windows.length === 0)
        continue;
      // The same login seen from two environments is one account.
      const key = limits.credentialFingerprint ?? `${environmentId}:${provider.instanceId}`;
      if (chips.has(key)) continue;
      const shown = windows.map((window) => ({
        label: window.label,
        left: remainingPercent(window),
        resetsAt: window.resetsAt ?? null,
        window,
      }));
      const tightest = shown.reduce((worst, window) => (window.left < worst.left ? window : worst));
      const left = tightest.left;
      chips.set(key, {
        key,
        name: resolveProviderInstanceDisplayName(provider),
        left,
        tone: usageTone(left),
        resetsAt: tightest.resetsAt,
        windows: shown,
      });
    }
  }
  return [...chips.values()].toSorted((a, b) => a.left - b.left).slice(0, MAX_USAGE_CHIPS);
}

/** Model-specific windows only apply to some threads, so the bar leaves them to the thread view. */
function isShownWindow(window: ServerProviderUsageWindow): boolean {
  return window.modelIds === undefined || window.modelIds.length === 0;
}

export function worstMachineLevel(
  pressures: ReadonlyArray<HostPressure | undefined>,
): HostPressureLevel {
  let worst: HostPressureLevel = "none";
  for (const pressure of pressures) {
    if (pressure === undefined) continue;
    const level = worstHostPressureLevel(pressure);
    if (level === "severe") return "severe";
    if (level === "elevated") worst = "elevated";
  }
  return worst;
}

export function parseHiddenItems(value: ReadonlyArray<string>): ReadonlySet<StatusBarItem> {
  return new Set(
    value.filter((item): item is StatusBarItem => STATUS_BAR_ITEMS.includes(item as StatusBarItem)),
  );
}

export interface WorkspaceSummary {
  readonly branch: string | null;
  /** The worktree's folder name; null when the thread works in the project folder. */
  readonly worktreeName: string | null;
  readonly changes: {
    readonly files: number;
    readonly insertions: number;
    readonly deletions: number;
  } | null;
}

/** The open thread's checkout. Null outside a repository, where there is nothing to show. */
export function summarizeWorkspace(input: {
  readonly branch: string | null;
  readonly worktreePath: string | null;
  readonly status: {
    readonly isRepo: boolean;
    readonly refName: string | null;
    readonly hasWorkingTreeChanges: boolean;
    readonly workingTree: {
      readonly files: ReadonlyArray<unknown>;
      readonly fileCount?: number | undefined;
      readonly insertions: number;
      readonly deletions: number;
    };
  } | null;
}): WorkspaceSummary | null {
  const { status } = input;
  if (status?.isRepo === false) return null;
  const branch = status?.refName ?? input.branch;
  const worktreeName = input.worktreePath?.split(/[\\/]/).findLast(Boolean) ?? null;
  if (branch === null && worktreeName === null) return null;
  const tree = status?.workingTree;
  return {
    branch,
    worktreeName,
    changes:
      status?.hasWorkingTreeChanges && tree
        ? {
            files: tree.fileCount ?? tree.files.length,
            insertions: tree.insertions,
            deletions: tree.deletions,
          }
        : null,
  };
}
