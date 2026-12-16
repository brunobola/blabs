import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { EnvironmentId, type ServerProvider } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  agentActivityKey,
  parseAgentActivity,
  parseHiddenItems,
  summarizeConnections,
  summarizeUsage,
  summarizeWorkspace,
  usageTone,
  worstMachineLevel,
} from "./statusBar.logic";

const LOCAL = EnvironmentId.make("local");
const REMOTE = EnvironmentId.make("remote");

const shell = (
  id: string,
  overrides: Partial<EnvironmentThreadShell> = {},
): EnvironmentThreadShell =>
  ({
    environmentId: LOCAL,
    id,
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
    updatedAt: "2026-11-29T10:00:00.000Z",
    ...overrides,
  }) as unknown as EnvironmentThreadShell;

const running = { status: "running" } as EnvironmentThreadShell["runtime"];

const provider = (
  instanceId: string,
  windows: ReadonlyArray<{
    label: string;
    usedPercent: number;
    modelIds?: string[];
    resetsAt?: string;
  }>,
  fingerprint?: string,
): ServerProvider =>
  ({
    instanceId,
    driver: "codex",
    displayName: instanceId,
    enabled: true,
    installed: true,
    status: "ready",
    auth: { status: "authenticated" },
    usageLimits: {
      checkedAt: "2026-11-29T10:00:00.000Z",
      windows: windows.map((window, index) => ({
        id: `w${index}`,
        kind: "session",
        ...window,
      })),
      ...(fingerprint ? { credentialFingerprint: fingerprint } : {}),
    },
  }) as unknown as ServerProvider;

describe("summarizeConnections", () => {
  it("shows the least healthy environment", () => {
    const summary = summarizeConnections([
      { label: "This PC", connection: { phase: "connected" } },
      { label: "Server", connection: { phase: "reconnecting" } },
    ]);
    expect(summary).toEqual({ total: 2, connected: 1, phase: "reconnecting", label: "Server" });
  });

  it("has no phase without environments", () => {
    expect(summarizeConnections([]).phase).toBeNull();
  });
});

describe("agentActivityKey", () => {
  it("counts working threads and threads that need the user", () => {
    const activity = parseAgentActivity(
      agentActivityKey([
        shell("a", { runtime: running, updatedAt: "2026-11-29T10:00:00.000Z" }),
        shell("b", { runtime: running, updatedAt: "2026-11-29T11:00:00.000Z" }),
        shell("c", { hasPendingApprovals: true, updatedAt: "2026-11-29T12:00:00.000Z" }),
        shell("d", { hasPendingUserInput: true, updatedAt: "2026-11-29T09:00:00.000Z" }),
        shell("e"),
      ]),
    );
    expect(activity.working).toBe(2);
    expect(activity.needsYou).toBe(2);
    expect(activity.nextWorking?.threadId).toBe("b");
    expect(activity.nextNeedsYou?.threadId).toBe("d");
  });

  it("ignores archived and deleted threads", () => {
    const activity = parseAgentActivity(
      agentActivityKey([
        shell("a", { runtime: running, archivedAt: "2026-11-29T10:00:00.000Z" }),
        shell("b", { hasPendingApprovals: true, deletedAt: "2026-11-29T10:00:00.000Z" }),
      ]),
    );
    expect(activity).toEqual({ working: 0, needsYou: 0, nextWorking: null, nextNeedsYou: null });
  });

  it("leaves subagents and side chats to their parent row", () => {
    const activity = parseAgentActivity(
      agentActivityKey([
        shell("parent", { hasPendingApprovals: true }),
        shell("child", {
          hasPendingApprovals: true,
          lineage: { relationshipToParent: "subagent" },
          updatedAt: "2026-11-29T09:00:00.000Z",
        } as Partial<EnvironmentThreadShell>),
        shell("side", {
          runtime: running,
          lineage: { sideChat: true },
        } as Partial<EnvironmentThreadShell>),
      ]),
    );
    expect(activity.needsYou).toBe(1);
    expect(activity.working).toBe(0);
    expect(activity.nextNeedsYou?.threadId).toBe("parent");
  });

  it("returns the same key while the counts stay the same", () => {
    const before = agentActivityKey([shell("a", { runtime: running })]);
    const after = agentActivityKey([shell("a", { runtime: running, title: "Renamed" })]);
    expect(after).toBe(before);
  });
});

describe("summarizeUsage", () => {
  it("shows the tightest window per account, tightest account first", () => {
    const chips = summarizeUsage(
      new Map([
        [
          LOCAL,
          [
            provider("codex", [
              { label: "Session", usedPercent: 40 },
              { label: "Weekly", usedPercent: 85 },
            ]),
            provider("claude", [{ label: "Session", usedPercent: 10 }]),
          ],
        ],
      ]),
      new Set([LOCAL]),
    );
    expect(chips.map((chip) => [chip.name, chip.left, chip.tone])).toEqual([
      ["codex", 15, "warning"],
      ["claude", 90, "ok"],
    ]);
  });

  it("names when the tightest window resets", () => {
    const [chip] = summarizeUsage(
      new Map([
        [
          LOCAL,
          [
            provider("codex", [
              { label: "Session", usedPercent: 30, resetsAt: "2026-11-29T12:00:00.000Z" },
              { label: "Weekly", usedPercent: 90, resetsAt: "2026-12-02T00:00:00.000Z" },
            ]),
          ],
        ],
      ]),
      new Set([LOCAL]),
    );
    expect(chip?.resetsAt).toBe("2026-12-02T00:00:00.000Z");
    expect(chip?.windows.map((window) => window.resetsAt)).toEqual([
      "2026-11-29T12:00:00.000Z",
      "2026-12-02T00:00:00.000Z",
    ]);
  });

  it("skips disconnected environments, model-only windows and repeated logins", () => {
    const chips = summarizeUsage(
      new Map([
        [LOCAL, [provider("codex", [{ label: "Session", usedPercent: 50 }], "same")]],
        [REMOTE, [provider("codex", [{ label: "Session", usedPercent: 99 }], "same")]],
        [
          EnvironmentId.make("other"),
          [provider("pro", [{ label: "Pro", usedPercent: 99, modelIds: ["x"] }])],
        ],
      ]),
      new Set([LOCAL, REMOTE, EnvironmentId.make("other")]),
    );
    expect(chips.map((chip) => chip.left)).toEqual([50]);
  });
});

describe("helpers", () => {
  it("uses the thread details thresholds", () => {
    expect([usageTone(50), usageTone(20), usageTone(10)]).toEqual(["ok", "warning", "error"]);
  });

  it("reports the worst machine pressure", () => {
    const calm = { memory: "none", cpu: "none", io: "none", disk: "none" } as const;
    expect(worstMachineLevel([undefined])).toBe("none");
    expect(worstMachineLevel([{ ...calm, cpu: "elevated" } as never])).toBe("elevated");
    expect(
      worstMachineLevel([
        { ...calm, cpu: "elevated" } as never,
        { ...calm, memory: "severe" } as never,
      ]),
    ).toBe("severe");
  });

  it("drops unknown hidden items", () => {
    expect([...parseHiddenItems(["usage", "nope"])]).toEqual(["usage"]);
  });
});

describe("summarizeWorkspace", () => {
  const status = (
    over: Partial<Parameters<typeof summarizeWorkspace>[0]["status"] & object> = {},
  ) => ({
    isRepo: true,
    refName: "feature/live",
    hasWorkingTreeChanges: false,
    workingTree: { files: [], insertions: 0, deletions: 0 },
    ...over,
  });

  it("prefers the live branch and names the worktree by its folder on any OS", () => {
    expect(
      summarizeWorkspace({
        branch: "feature/old",
        worktreePath: "C:\\work\\repo-worktrees\\fix-menu\\",
        status: status(),
      }),
    ).toEqual({ branch: "feature/live", worktreeName: "fix-menu", changes: null });
  });

  it("counts uncommitted changes, and shows nothing outside a repository", () => {
    expect(
      summarizeWorkspace({
        branch: "main",
        worktreePath: null,
        status: status({
          hasWorkingTreeChanges: true,
          workingTree: { files: [{}, {}], fileCount: 5, insertions: 12, deletions: 3 },
        }),
      })?.changes,
    ).toEqual({ files: 5, insertions: 12, deletions: 3 });
    expect(
      summarizeWorkspace({ branch: "main", worktreePath: null, status: status({ isRepo: false }) }),
    ).toBeNull();
  });
});
