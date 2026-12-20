import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { resolveThreadListStatus } from "@t3tools/client-runtime/state/thread-status";
import { isListedThreadLineage, type ScopedProjectRef } from "@t3tools/contracts";

import type { ThreadTarget } from "./statusBar.logic";

// Fork-only (Blabs). The status bar's pinned projects: the pin is upstream's, so pinning from the
// project menu, the command palette or the new thread screen also fills this strip.

const MAX_SWITCHER_PROJECTS = 9;

export interface SwitcherProject {
  /** The sidebar scope key of the logical project. */
  readonly key: string;
  readonly label: string;
  readonly memberKeys: ReadonlyArray<string>;
}

const memberKey = (environmentId: string, projectId: string) =>
  `${environmentId}\u0000${projectId}`;

export function switcherProjects(
  groups: ReadonlyArray<{
    readonly projectKey: string;
    readonly displayName: string;
    readonly memberProjectRefs: ReadonlyArray<ScopedProjectRef>;
    readonly pinned: boolean;
    readonly archived: boolean;
  }>,
): ReadonlyArray<SwitcherProject> {
  return groups
    .filter((group) => group.pinned && !group.archived)
    .slice(0, MAX_SWITCHER_PROJECTS)
    .map((group) => ({
      key: group.projectKey,
      label: group.displayName,
      memberKeys: group.memberProjectRefs.map((ref) => memberKey(ref.environmentId, ref.projectId)),
    }));
}

export interface ProjectActivity {
  readonly needsYou: number;
  readonly working: number;
  /** The thread a switch opens: the one waiting longest on you, else the latest one. */
  readonly open: ThreadTarget | null;
}

const NEEDS_YOU = new Set(["approval", "input", "request"]);
const WORKING = new Set(["working", "preparing"]);

/**
 * Activity per pinned project, keyed by project. A string, so the strip re-renders only when a
 * count or the thread a switch opens changes, not on every streamed token.
 */
export function projectActivityKey(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  projects: ReadonlyArray<SwitcherProject>,
): string {
  const projectOf = new Map<string, string>();
  for (const project of projects) {
    for (const key of project.memberKeys) projectOf.set(key, project.key);
  }
  const totals = new Map<
    string,
    {
      needsYou: number;
      working: number;
      waiting: EnvironmentThreadShell | null;
      latest: EnvironmentThreadShell | null;
    }
  >();
  for (const thread of threads) {
    if (thread.archivedAt !== null || thread.deletedAt !== null) continue;
    if (!isListedThreadLineage(thread.lineage)) continue;
    const project = projectOf.get(memberKey(thread.environmentId, thread.projectId));
    if (project === undefined) continue;
    const entry = totals.get(project) ?? { needsYou: 0, working: 0, waiting: null, latest: null };
    const status = resolveThreadListStatus(thread);
    if (NEEDS_YOU.has(status)) {
      entry.needsYou += 1;
      if (entry.waiting === null || thread.updatedAt < entry.waiting.updatedAt)
        entry.waiting = thread;
    } else if (WORKING.has(status)) {
      entry.working += 1;
    }
    if (entry.latest === null || thread.updatedAt > entry.latest.updatedAt) entry.latest = thread;
    totals.set(project, entry);
  }
  const result: Record<string, ProjectActivity> = {};
  for (const project of projects) {
    const entry = totals.get(project.key);
    const open = entry?.waiting ?? entry?.latest ?? null;
    result[project.key] = {
      needsYou: entry?.needsYou ?? 0,
      working: entry?.working ?? 0,
      open: open === null ? null : { environmentId: open.environmentId, threadId: open.id },
    };
  }
  return JSON.stringify(result);
}

export function parseProjectActivity(key: string): Readonly<Record<string, ProjectActivity>> {
  return JSON.parse(key) as Record<string, ProjectActivity>;
}

/** The project the sidebar is scoped to, when it is exactly one pinned project. */
export function activeSwitcherKey(
  projects: ReadonlyArray<SwitcherProject>,
  scopeKeys: ReadonlyArray<string>,
): string | null {
  if (scopeKeys.length !== 1) return null;
  return projects.some((project) => project.key === scopeKeys[0]) ? scopeKeys[0]! : null;
}

/**
 * Steps through the pinned projects and then All projects, so the way out is always one more step.
 * Returns the project key to scope to, or null for All projects.
 */
export function stepSwitcher(
  projects: ReadonlyArray<SwitcherProject>,
  active: string | null,
  step: 1 | -1,
): string | null {
  if (projects.length === 0) return null;
  const stops = [null, ...projects.map((project) => project.key)];
  const index = stops.indexOf(active);
  return stops[(index + step + stops.length) % stops.length] ?? null;
}

/** A two-finger swipe over the strip: horizontal intent only, so vertical scrolling stays put. */
export function swipeStep(deltaX: number, deltaY: number, shiftKey: boolean): 1 | -1 | 0 {
  const horizontal = shiftKey && deltaX === 0 ? deltaY : deltaX;
  if (!shiftKey && Math.abs(deltaX) <= Math.abs(deltaY)) return 0;
  if (Math.abs(horizontal) < 24) return 0;
  return horizontal > 0 ? 1 : -1;
}
