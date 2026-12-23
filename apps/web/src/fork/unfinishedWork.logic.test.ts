import { type VcsStatusResult } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";
import { mSource } from "gt-react";

import { findUnfinishedWork, finishingAction, isPlainlyFinished } from "./unfinishedWork.logic";

const status = (over: Record<string, unknown> = {}) =>
  ({
    isRepo: true,
    sourceControlProvider: { kind: "github", name: "GitHub", baseUrl: "https://github.com" },
    hasPrimaryRemote: true,
    isDefaultRef: false,
    refName: "feature",
    hasWorkingTreeChanges: false,
    workingTree: { files: [], insertions: 0, deletions: 0 },
    branchChanges: { baseRef: "development", insertions: 5, deletions: 1 },
    hasUpstream: true,
    aheadCount: 0,
    behindCount: 0,
    aheadOfDefaultCount: 2,
    pr: null,
    ...over,
  }) as unknown as VcsStatusResult;

const pr = (state: "open" | "merged" | "closed") => ({ number: 1, baseRef: "development", state });
const dirty = {
  hasWorkingTreeChanges: true,
  workingTree: { files: [{ path: "a.ts" }, { path: "b.ts" }], insertions: 2, deletions: 0 },
};
const action = (over: Record<string, unknown>) => finishingAction(status(over), mSource)?.action;

describe("findUnfinishedWork", () => {
  it.each([
    ["not a repository", { isRepo: false }],
    ["an open, pushed pull request", { pr: pr("open") }],
    // Merging deletes the remote branch, so every landed commit counts as ahead again.
    [
      "a merged branch whose remote is gone",
      { pr: pr("merged"), hasUpstream: false, aheadCount: 4 },
    ],
    [
      "no changes against a base ahead of main",
      { branchChanges: { baseRef: "development", insertions: 0, deletions: 0 } },
    ],
    ["a clean repository without a remote", { hasPrimaryRemote: false }],
  ])("lets %s close", (_, over) => {
    expect(findUnfinishedWork(status(over), true)).toBeNull();
  });

  it("reports each kind of loose work", () => {
    expect(findUnfinishedWork(status(dirty), true)).toEqual({
      uncommittedFiles: 2,
      unpushedCommits: 0,
      missingPullRequest: true,
    });
    expect(findUnfinishedWork(status({ aheadCount: 3, pr: pr("open") }), true)).toEqual({
      uncommittedFiles: 0,
      unpushedCommits: 3,
      missingPullRequest: false,
    });
    expect(findUnfinishedWork(status({ ...dirty, pr: pr("merged") }), true)?.uncommittedFiles).toBe(
      2,
    );
  });

  it("reports a clean branch whose commits never left this computer", () => {
    const local = status({ hasUpstream: false, aheadCount: 1 });
    expect(findUnfinishedWork(local, true)?.unpushedCommits).toBe(1);
    expect(findUnfinishedWork(local, false)).toBeNull();
  });

  it("claims nothing about a remote it has not read", () => {
    expect(findUnfinishedWork(status(dirty), false)).toEqual({
      uncommittedFiles: 2,
      unpushedCommits: 0,
      missingPullRequest: false,
    });
    expect(isPlainlyFinished(status())).toBe(false);
  });
});

describe("finishingAction", () => {
  it("offers the step the branch needs, and never one on the default branch", () => {
    expect(action(dirty)).toBe("commit_push_pr");
    expect(action({})).toBe("create_pr");
    expect(action({ ...dirty, pr: pr("open") })).toBe("commit_push");
    expect(action({ ...dirty, behindCount: 1 })).toBe("commit");
    expect(action({ ...dirty, sourceControlProvider: undefined })).toBe("commit_push");
    expect(action({ aheadCount: 1, behindCount: 1 })).toBeUndefined();
    expect(action({ ...dirty, isDefaultRef: true })).toBeUndefined();
    expect(action({ ...dirty, refName: null })).toBeUndefined();
  });
});
