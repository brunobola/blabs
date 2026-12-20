import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { EnvironmentId, ProjectId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  activeSwitcherKey,
  parseProjectActivity,
  projectActivityKey,
  stepSwitcher,
  swipeStep,
  switcherProjects,
} from "./projectSwitcher.logic";

const LOCAL = EnvironmentId.make("local");

const group = (key: string, pinned: boolean, archived = false) => ({
  projectKey: key,
  displayName: key.toUpperCase(),
  memberProjectRefs: [{ environmentId: LOCAL, projectId: ProjectId.make(`${key}-id`) }],
  pinned,
  archived,
});

const thread = (
  id: string,
  project: string,
  overrides: Partial<EnvironmentThreadShell> = {},
): EnvironmentThreadShell =>
  ({
    environmentId: LOCAL,
    id,
    projectId: `${project}-id`,
    runtime: null,
    hasPendingApprovals: false,
    hasPendingUserInput: false,
    pendingSubagentRequest: null,
    pendingGuestMessageCount: 0,
    pendingBackgroundTasks: [],
    connectionPhase: "connected",
    archivedAt: null,
    deletedAt: null,
    lineage: {},
    updatedAt: "2026-12-20T10:00:00.000Z",
    ...overrides,
  }) as unknown as EnvironmentThreadShell;

const projects = switcherProjects([
  group("a", true),
  group("b", false),
  group("c", true),
  group("d", true, true),
]);

describe("switcherProjects", () => {
  it("keeps pinned, open projects in order", () => {
    expect(projects.map((project) => project.key)).toEqual(["a", "c"]);
  });
});

describe("projectActivityKey", () => {
  it("counts per project and opens the thread waiting longest, else the latest", () => {
    const activity = parseProjectActivity(
      projectActivityKey(
        [
          thread("a1", "a", { updatedAt: "2026-12-20T09:00:00.000Z" }),
          thread("a2", "a", {
            hasPendingApprovals: true,
            updatedAt: "2026-12-20T08:00:00.000Z",
          }),
          thread("c1", "c", { runtime: { status: "running" } } as Partial<EnvironmentThreadShell>),
          thread("b1", "b", { hasPendingApprovals: true }),
        ],
        projects,
      ),
    );
    expect(activity.a).toEqual({
      needsYou: 1,
      working: 0,
      open: { environmentId: LOCAL, threadId: "a2" },
    });
    expect(activity.c).toMatchObject({ needsYou: 0, working: 1, open: { threadId: "c1" } });
    expect(activity.b).toBeUndefined();
  });

  it("returns the same key while the counts stay the same", () => {
    const before = projectActivityKey([thread("a1", "a")], projects);
    expect(projectActivityKey([thread("a1", "a", { title: "Renamed" })], projects)).toBe(before);
  });
});

describe("switching", () => {
  it("steps through the pinned projects and back to all projects", () => {
    expect(stepSwitcher(projects, null, 1)).toBe("a");
    expect(stepSwitcher(projects, "a", 1)).toBe("c");
    expect(stepSwitcher(projects, "c", 1)).toBeNull();
    expect(stepSwitcher(projects, null, -1)).toBe("c");
    expect(stepSwitcher([], null, 1)).toBeNull();
  });

  it("is active only when the sidebar shows exactly one pinned project", () => {
    expect(activeSwitcherKey(projects, ["a"])).toBe("a");
    expect(activeSwitcherKey(projects, ["a", "c"])).toBeNull();
    expect(activeSwitcherKey(projects, ["b"])).toBeNull();
  });

  it("reads a sideways swipe, or Shift with the wheel, and ignores vertical scrolling", () => {
    expect(swipeStep(40, 5, false)).toBe(1);
    expect(swipeStep(-40, 5, false)).toBe(-1);
    expect(swipeStep(5, 40, false)).toBe(0);
    expect(swipeStep(10, 2, false)).toBe(0);
    expect(swipeStep(0, 100, true)).toBe(1);
  });
});
