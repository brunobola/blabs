import type { VcsStatusResult } from "@t3tools/contracts";
import * as Schema from "effect/Schema";

import { resolveQuickAction } from "../components/GitActionsControl.logic";
import type { MessageResolver } from "../i18n/messages";

// Fork-only (Blabs). What a thread's branch still needs before the thread is closed.

export const UnfinishedWorkMode = Schema.Literals(["off", "worktrees", "all"]);
export type UnfinishedWorkMode = typeof UnfinishedWorkMode.Type;

export interface UnfinishedWork {
  readonly uncommittedFiles: number;
  readonly unpushedCommits: number;
  readonly missingPullRequest: boolean;
}

const canHostPullRequest = (status: VcsStatusResult) =>
  status.hasPrimaryRemote &&
  status.refName !== null &&
  !status.isDefaultRef &&
  status.sourceControlProvider !== undefined &&
  status.sourceControlProvider.kind !== "unknown";

const differsFromBase = (status: VcsStatusResult) =>
  status.branchChanges
    ? status.branchChanges.insertions + status.branchChanges.deletions > 0
    : (status.aheadOfDefaultCount ?? status.aheadCount) > 0;

/** Whether a local read already proves the branch holds nothing of its own. */
export function isPlainlyFinished(status: VcsStatusResult): boolean {
  if (!status.isRepo) return true;
  if (status.hasWorkingTreeChanges) return false;
  if (!status.hasPrimaryRemote) return true;
  return !status.isDefaultRef && status.branchChanges !== undefined && !differsFromBase(status);
}

/**
 * `remoteKnown` is the caller's to say: a status whose remote was never read holds zeros and no
 * pull request, exactly like a branch that is in sync.
 */
export function findUnfinishedWork(
  status: VcsStatusResult,
  remoteKnown: boolean,
): UnfinishedWork | null {
  if (isPlainlyFinished(status)) return null;
  const landed = status.pr?.state === "merged" || status.pr?.state === "closed";
  const uncommittedFiles = status.hasWorkingTreeChanges
    ? Math.max(1, status.workingTree.fileCount ?? status.workingTree.files.length)
    : 0;
  // Merging often deletes the remote branch, which makes its landed commits look unpushed.
  const unpushedCommits = remoteKnown && status.hasPrimaryRemote && !landed ? status.aheadCount : 0;
  const missingPullRequest =
    remoteKnown && canHostPullRequest(status) && status.pr === null && differsFromBase(status);
  return uncommittedFiles > 0 || unpushedCommits > 0 || missingPullRequest
    ? { uncommittedFiles, unpushedCommits, missingPullRequest }
    : null;
}

/** The one Git action that finishes the branch, or null when a person has to decide. */
export function finishingAction(status: VcsStatusResult, resolve: MessageResolver) {
  // One click must never land work straight on the default branch.
  if (status.isDefaultRef) return null;
  const quick = resolveQuickAction(
    status,
    false,
    // Without a host for pull requests the branch only needs a push, as on the default branch.
    !canHostPullRequest(status),
    status.hasPrimaryRemote,
    resolve,
  );
  return quick.kind === "run_action" && !quick.disabled && quick.action !== undefined
    ? { action: quick.action, label: quick.label }
    : null;
}

export function baseBranchName(status: VcsStatusResult): string | null {
  const base = status.pr?.baseRef ?? status.branchChanges?.baseRef ?? null;
  return base === null ? null : base.replace(/^(?:refs\/remotes\/)?origin\//, "");
}

export function finishBranchPrompt(status: VcsStatusResult): string {
  const base = baseBranchName(status);
  const target = base === null ? "the base branch" : `\`${base}\``;
  const steps = [
    "Commit the pending changes that belong to this task. If a file looks unrelated or private, leave it out and tell me.",
    ...(status.hasPrimaryRemote
      ? [
          `Fetch the remote and merge the latest ${target} into this branch. Resolve conflicts keeping the intent of both sides, and ask me when the right choice is not clear.`,
        ]
      : []),
    "Run the checks that cover these changes and fix what fails.",
    ...(status.hasPrimaryRemote
      ? [
          canHostPullRequest(status)
            ? `Push the branch and open a pull request into ${target}, unless one is already open. Follow the repository's template.`
            : "Push the branch.",
        ]
      : []),
  ];
  return [
    "Finish the work on this branch so it is ready for review:",
    "",
    ...steps.map((step, index) => `${index + 1}. ${step}`),
    "",
    "Do not merge the pull request or force-push. End with what is done and what still needs me.",
  ].join("\n");
}
