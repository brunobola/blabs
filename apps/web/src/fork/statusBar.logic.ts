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

export const STATUS_BAR_ITEMS = [
  "connection",
  "projects",
  "workspace",
  "agents",
  "usage",
  "machine",
] as const;
export type StatusBarItem = (typeof STATUS_BAR_ITEMS)[number];

export const STATUS_BAR_ITEM_LABELS: Record<StatusBarItem, string | Msg> = {
  connection: msg({ context: "status bar item: server connection" })`Connection`,
  projects: msg({ context: "status bar item: pinned projects to switch between" })`Pinned projects`,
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

/**
 * The BolaLabs theme's meter thresholds, shared by the status bar and the picker rings.
 * Upstream's thread details turn amber at 20% and red at 10%; the earlier warning leaves time to switch.
 */
export function usageTone(left: number): StatusTone {
  if (left < 15) return "error";
  if (left < 35) return "warning";
  return "ok";
}

export interface ProviderUsage {
  /** Room left in the tightest window, 0-100. */
  readonly left: number;
  readonly tone: StatusTone;
  readonly resetsAt: string | null;
  readonly windows: ReadonlyArray<UsageChipWindow>;
}

/** The usage one provider account reports, or null when it reports none we can show. */
export function tightestUsage(provider: ServerProvider): ProviderUsage | null {
  if (providersWithLimits([provider]).length === 0) return null;
  const limits = provider.usageLimits;
  const windows = (limits?.windows ?? []).filter(isShownWindow);
  if (limits === undefined || limits.unavailable !== undefined || windows.length === 0) return null;
  const shown = windows.map((window) => ({
    label: window.label,
    left: remainingPercent(window),
    resetsAt: window.resetsAt ?? null,
    window,
  }));
  const tightest = shown.reduce((worst, window) => (window.left < worst.left ? window : worst));
  return {
    left: tightest.left,
    tone: usageTone(tightest.left),
    resetsAt: tightest.resetsAt,
    windows: shown,
  };
}

/** The account a thread runs on, the same rule the composer uses. */
export interface ProviderTarget {
  readonly environmentId: EnvironmentId;
  readonly instanceId: string;
}

/** A string, so a status bar selector re-renders only when the open thread changes account. */
export function threadProviderKey(
  thread: Pick<EnvironmentThreadShell, "environmentId" | "modelSelection" | "runtime"> | null,
): string | null {
  if (thread === null) return null;
  const instanceId = thread.runtime?.providerInstanceId ?? thread.modelSelection.instanceId;
  return `${thread.environmentId}\u0000${instanceId}`;
}

export function parseProviderKey(key: string | null): ProviderTarget | null {
  if (key === null) return null;
  const [environmentId, instanceId] = key.split("\u0000");
  if (!environmentId || !instanceId) return null;
  return { environmentId: environmentId as EnvironmentId, instanceId };
}

const MAX_USAGE_CHIPS = 3;

/**
 * One chip per account, tightest first. The open thread's account, when given, goes first
 * even if others are tighter: it is the one the next message spends.
 */
export function summarizeUsage(
  providersByEnvironment: ReadonlyMap<EnvironmentId, ReadonlyArray<ServerProvider>>,
  connectedEnvironmentIds: ReadonlySet<EnvironmentId>,
  current: ProviderTarget | null = null,
): ReadonlyArray<UsageChip> {
  const chips = new Map<string, UsageChip>();
  let currentKey: string | null = null;
  for (const [environmentId, providers] of providersByEnvironment) {
    if (!connectedEnvironmentIds.has(environmentId)) continue;
    for (const provider of providers) {
      const usage = tightestUsage(provider);
      if (usage === null) continue;
      // The same login seen from two environments is one account.
      const key =
        provider.usageLimits?.credentialFingerprint ?? `${environmentId}:${provider.instanceId}`;
      if (
        current !== null &&
        current.environmentId === environmentId &&
        current.instanceId === provider.instanceId
      ) {
        currentKey = key;
      }
      if (chips.has(key)) continue;
      chips.set(key, { key, name: resolveProviderInstanceDisplayName(provider), ...usage });
    }
  }
  const sorted = [...chips.values()].toSorted((a, b) => a.left - b.left);
  const first = currentKey === null ? undefined : chips.get(currentKey);
  if (first === undefined) return sorted.slice(0, MAX_USAGE_CHIPS);
  return [first, ...sorted.filter((chip) => chip !== first)].slice(0, MAX_USAGE_CHIPS);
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
