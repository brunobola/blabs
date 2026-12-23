import { threadRuntimeIsActive } from "@t3tools/client-runtime/state/models";
import { AuthSourceControlWriteScope } from "@t3tools/contracts";
import { msg, part, plural, select, T, useGT, useMessages } from "gt-react";
import {
  ArrowRightIcon,
  BotIcon,
  CloudUploadIcon,
  FileWarningIcon,
  GitBranchIcon,
  type LucideIcon,
} from "lucide-react";
import { type ReactNode, useRef } from "react";

import { DiffStatLabel } from "~/components/chat/DiffStatLabel";
import { changeRequestTermKind } from "~/components/pullRequest/changeRequestTerm";
import { StartTruncatedPath } from "~/components/StartTruncatedPath";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "~/components/ui/dialog";
import { Spinner } from "~/components/ui/spinner";
import { useOpenPrLink } from "~/lib/openPullRequestLink";
import { getSourceControlPresentation } from "~/sourceControlPresentation";
import { useThreadShell } from "~/state/entities";
import { useEnvironmentScope } from "~/state/session";
import { askAgentToFinish, finishBranch } from "./finishBranch";
import {
  answerUnfinishedThreads,
  type UnfinishedThread,
  useUnfinishedThreads,
} from "./unfinishedWork";
import { baseBranchName, findUnfinishedWork, finishingAction } from "./unfinishedWork.logic";

const LISTED_FILES = 3;

export function UnfinishedWorkDialog() {
  const threads = useUnfinishedThreads((state) => state.threads);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [only] = threads;
  return (
    <Dialog
      open={threads.length > 0}
      onOpenChange={(open) => {
        if (!open) answerUnfinishedThreads(false);
      }}
    >
      {/* Enter must not push a branch right after the shortcut that asked to settle. */}
      <DialogPopup initialFocus={cancelRef}>
        {only === undefined ? null : threads.length === 1 ? (
          <OneThread key={only.key} thread={only} cancelRef={cancelRef} />
        ) : (
          <SeveralThreads threads={threads} cancelRef={cancelRef} />
        )}
      </DialogPopup>
    </Dialog>
  );
}

type CancelRef = { readonly cancelRef: React.RefObject<HTMLButtonElement | null> };

function OneThread({ thread, cancelRef }: { thread: UnfinishedThread } & CancelRef) {
  const gt = useGT();
  const m = useMessages();
  const openPullRequest = useOpenPrLink(thread.threadRef);
  const canWrite = useEnvironmentScope(thread.threadRef.environmentId, AuthSourceControlWriteScope);
  const agentWorking = threadRuntimeIsActive(useThreadShell(thread.threadRef)?.runtime);
  const { status } = thread;
  const checking = thread.remote === "reading";
  const branchCanFinish = status.refName !== null && !status.isDefaultRef;
  const next = canWrite && !agentWorking ? finishingAction(status, m) : null;
  const opensPullRequest =
    next !== null && (next.action === "create_pr" || next.action === "commit_push_pr");
  const presentation = getSourceControlPresentation(status.sourceControlProvider);
  const ActionIcon = opensPullRequest ? presentation.Icon : CloudUploadIcon;
  const term = changeRequestTermKind(presentation.terminology);
  const base = baseBranchName(status);
  const finish = (run: () => void) => {
    thread.answer(false);
    run();
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          <T>This branch is not finished</T>
        </DialogTitle>
        <DialogDescription>
          {agentWorking
            ? gt`The agent is still working in "${{ title: thread.title }}".`
            : opensPullRequest && thread.closing === "settle" && thread.settlesOnMerge
              ? gt`"${{ title: thread.title }}" settles by itself once its ${select(
                  { term },
                  { mr: "merge request", cr: "change request", other: "pull request" },
                )} merges.`
              : thread.closing === "settle"
                ? gt`Finish the branch first, or settle "${{ title: thread.title }}" as it is.`
                : gt`Finish the branch first, or archive "${{ title: thread.title }}" as it is.`}
        </DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <BranchCard thread={thread} showFiles />
        {branchCanFinish && !agentWorking ? (
          <div className="flex flex-col gap-3 rounded-lg border border-dashed px-3 py-2.5 sm:flex-row sm:items-center">
            <BotIcon aria-hidden className="size-4 shrink-0 text-muted-foreground max-sm:hidden" />
            <p className="min-w-0 flex-1 text-muted-foreground text-sm">
              {base === null || !status.hasPrimaryRemote
                ? gt`The agent can commit, run the checks and leave the branch ready for review.`
                : gt`The agent can bring in ${{ base }}, solve conflicts, run the checks and leave the branch ready for review.`}
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => finish(() => void askAgentToFinish(thread))}
            >
              {gt`Ask the agent`}
            </Button>
          </div>
        ) : null}
      </DialogPanel>
      <DialogFooter>
        <Button ref={cancelRef} variant="ghost" onClick={() => thread.answer(false)}>
          <T>Cancel</T>
        </Button>
        <Button variant="outline" onClick={() => thread.answer(true)}>
          {thread.closing === "settle" ? gt`Settle anyway` : gt`Archive anyway`}
        </Button>
        {next ? (
          <Button
            disabled={checking}
            onClick={() => finish(() => void finishBranch(thread, next.action, openPullRequest))}
          >
            {checking ? <Spinner /> : <ActionIcon />}
            {next.label}
          </Button>
        ) : null}
      </DialogFooter>
    </>
  );
}

function SeveralThreads({
  threads,
  cancelRef,
}: { threads: ReadonlyArray<UnfinishedThread> } & CancelRef) {
  const gt = useGT();
  const archiving = threads.every((thread) => thread.closing === "archive");
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {gt`${plural(
            { count: threads.length },
            {
              one: part`${{ count: threads.length }} branch is not finished`,
              other: part`${{ count: threads.length }} branches are not finished`,
            },
          )}`}
        </DialogTitle>
        <DialogDescription>
          <T>
            Keep these threads open to finish them one at a time. The others in your selection are
            not affected.
          </T>
        </DialogDescription>
      </DialogHeader>
      <DialogPanel>
        {threads.map((thread) => (
          <BranchCard key={thread.key} thread={thread} title={thread.title} />
        ))}
      </DialogPanel>
      <DialogFooter>
        <Button variant="outline" onClick={() => answerUnfinishedThreads(true)}>
          {archiving ? gt`Archive anyway` : gt`Settle anyway`}
        </Button>
        <Button ref={cancelRef} onClick={() => answerUnfinishedThreads(false)}>
          <T>Keep open</T>
        </Button>
      </DialogFooter>
    </>
  );
}

function BranchCard(props: { thread: UnfinishedThread; title?: string; showFiles?: boolean }) {
  const gt = useGT();
  const m = useMessages();
  const { status, remote } = props.thread;
  const work = findUnfinishedWork(status, remote === "known");
  const base = baseBranchName(status);
  const files = props.showFiles ? status.workingTree.files.slice(0, LISTED_FILES) : [];
  const hiddenFiles = (work?.uncommittedFiles ?? 0) - files.length;
  const presentation = getSourceControlPresentation(status.sourceControlProvider);
  const term = changeRequestTermKind(presentation.terminology);
  return (
    <section className="overflow-hidden rounded-lg border bg-muted/40 dark:bg-white/[0.035]">
      <header className="flex flex-col gap-1 border-b px-3 py-2.5">
        {props.title ? <p className="truncate font-medium text-sm">{props.title}</p> : null}
        <div className="flex min-w-0 items-center gap-1.5 text-sm">
          <GitBranchIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 truncate font-mono text-xs">
            {status.refName ?? gt`No branch`}
          </span>
          {base !== null && base !== status.refName ? (
            <>
              <ArrowRightIcon aria-hidden className="size-3 shrink-0 text-muted-foreground" />
              <span className="min-w-0 shrink-[2] truncate font-mono text-muted-foreground text-xs">
                {base}
              </span>
            </>
          ) : null}
          {status.branchChanges ? (
            <DiffStatLabel
              additions={status.branchChanges.insertions}
              deletions={status.branchChanges.deletions}
              layout="inline"
              className="ms-auto shrink-0 ps-2 text-xs"
            />
          ) : null}
        </div>
      </header>
      <ul className="flex flex-col gap-2 px-3 py-2.5">
        {work && work.uncommittedFiles > 0 ? (
          <Fact icon={FileWarningIcon}>
            {gt`${plural(
              { count: work.uncommittedFiles },
              {
                one: part`${{ count: work.uncommittedFiles }} file not committed`,
                other: part`${{ count: work.uncommittedFiles }} files not committed`,
              },
            )}`}
            {files.length > 0 ? (
              <span className="mt-1 flex flex-col gap-0.5 text-muted-foreground text-xs">
                {files.map((file) => (
                  <StartTruncatedPath key={file.path} path={file.path} className="font-mono" />
                ))}
                {hiddenFiles > 0 ? m(msg`and ${{ count: hiddenFiles }} more`) : null}
              </span>
            ) : null}
          </Fact>
        ) : null}
        {work && work.unpushedCommits > 0 ? (
          <Fact icon={CloudUploadIcon}>
            {gt`${plural(
              { count: work.unpushedCommits },
              {
                one: part`${{ count: work.unpushedCommits }} commit not pushed`,
                other: part`${{ count: work.unpushedCommits }} commits not pushed`,
              },
            )}`}
          </Fact>
        ) : null}
        {work?.missingPullRequest ? (
          <Fact icon={presentation.Icon}>
            {gt`No ${select(
              { term },
              { mr: "merge request", cr: "change request", other: "pull request" },
            )} yet`}
          </Fact>
        ) : null}
        {remote === "reading" ? (
          <li className="flex items-center gap-2 text-muted-foreground text-sm">
            <Spinner size="sm" />
            <T>Checking the remote…</T>
          </li>
        ) : null}
      </ul>
    </section>
  );
}

function Fact({
  icon: Icon,
  children,
}: {
  icon: LucideIcon | ReturnType<typeof getSourceControlPresentation>["Icon"];
  children: ReactNode;
}) {
  return (
    <li className="flex items-start gap-2 text-sm">
      <Icon aria-hidden className="mt-0.5 size-3.5 shrink-0 text-warning-foreground" />
      <span className="min-w-0 flex-1">{children}</span>
    </li>
  );
}
