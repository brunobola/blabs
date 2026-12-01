import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentId, ProviderInstanceId } from "@t3tools/contracts";

// Fork-only. The models the user last sent with, read from thread shells the client already holds.

export interface RecentModel {
  readonly instanceId: ProviderInstanceId;
  readonly model: string;
}

export const MAX_RECENT_MODELS = 4;

/**
 * The most recently used models of each environment, newest first. Returned as a string so the
 * picker re-renders only when a list changes, not on every thread update.
 */
export function recentModelsKey(threads: ReadonlyArray<EnvironmentThreadShell>): string {
  const latest = new Map<EnvironmentId, Map<string, { recent: RecentModel; at: string }>>();
  for (const thread of threads) {
    if (thread.deletedAt !== null) continue;
    const at = thread.latestUserAuthoredMessageAt ?? thread.latestUserMessageAt;
    if (!at) continue;
    const { instanceId, model } = thread.modelSelection;
    const key = `${instanceId}\u0000${model}`;
    let models = latest.get(thread.environmentId);
    if (models === undefined) {
      models = new Map();
      latest.set(thread.environmentId, models);
    }
    const previous = models.get(key);
    if (previous === undefined || previous.at < at) {
      models.set(key, { recent: { instanceId, model }, at });
    }
  }
  const byEnvironment: Record<string, ReadonlyArray<RecentModel>> = {};
  for (const environmentId of [...latest.keys()].toSorted()) {
    byEnvironment[environmentId] = [...latest.get(environmentId)!.values()]
      .toSorted((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
      .slice(0, MAX_RECENT_MODELS)
      .map((entry) => entry.recent);
  }
  return JSON.stringify(byEnvironment);
}

export function recentModelsFor(
  key: string,
  environmentId: EnvironmentId | null,
): ReadonlyArray<RecentModel> {
  if (environmentId === null) return [];
  const byEnvironment = JSON.parse(key) as Record<string, ReadonlyArray<RecentModel> | undefined>;
  return byEnvironment[environmentId] ?? [];
}
