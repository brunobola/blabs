import {
  isAtomCommandInterrupted,
  runAtomCommand,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { GitStackedAction, ScopedThreadRef } from "@t3tools/contracts";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { getMessages, msg } from "gt-react";
import type { MouseEvent } from "react";

import { toBranchActionErrorMessage } from "../components/BranchToolbar.logic";
import { resolveGitActionProgressPresentation } from "../components/GitActionsControl.logic";
import { stackedThreadToast, toastManager } from "../components/ui/toast";
import { newMessageId, randomUUID } from "../lib/utils";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { readThreadShell } from "../state/entities";
import { threadEnvironment } from "../state/threads";
import { vcsActionManager } from "../state/vcs";
import type { UnfinishedThread } from "./unfinishedWork";
import { finishBranchPrompt } from "./unfinishedWork.logic";

const SUCCESS_TIMEOUT_MS = 10_000;

async function closeThread(thread: UnfinishedThread) {
  const m = await getMessages();
  const result = (await thread.close()) as Awaited<ReturnType<typeof runAtomCommand>>;
  if (result._tag === "Success" || isAtomCommandInterrupted(result)) return;
  toastManager.add(
    stackedThreadToast({
      type: "error",
      title:
        thread.closing === "settle"
          ? m(msg("Failed to settle thread"))
          : m(msg("Failed to archive thread")),
      description:
        thrownErrorMessage(squashAtomCommandFailure(result), m) ?? m(msg("An error occurred.")),
    }),
  );
}

/** Runs in the background with a toast; the thread stays open until the branch is safe. */
export async function finishBranch(
  thread: UnfinishedThread,
  action: GitStackedAction,
  openPullRequest: (
    event: MouseEvent<HTMLElement>,
    url: string,
    threadRef: ScopedThreadRef,
  ) => unknown,
) {
  const m = await getMessages();
  const { threadRef, cwd } = thread;
  const target = { environmentId: threadRef.environmentId, cwd };
  // Not scoped to the thread: it is usually closed from the sidebar while another one is open.
  const progress = (description: string) =>
    stackedThreadToast({
      type: "loading",
      title: m(msg`Finishing "${{ title: thread.title }}"`),
      description,
      timeout: 0,
      data: { hideCopyButton: true },
    });
  let shown = m(msg("Starting source control action..."));
  const toastId = toastManager.add(progress(shown));
  const stopProgress = appAtomRegistry.subscribe(vcsActionManager.stateAtom(target), (state) => {
    const status = resolveGitActionProgressPresentation(state, m)?.status;
    if (status === undefined || status === shown) return;
    shown = status;
    toastManager.update(toastId, progress(status));
  });
  const result = await runAtomCommand(
    appAtomRegistry,
    vcsActionManager.runStackedAction(target),
    {
      actionId: randomUUID(),
      action,
      threadId: threadRef.threadId,
      ...(thread.status.refName === null ? {} : { expectedBranch: thread.status.refName }),
    },
    { reportFailure: false },
  );
  stopProgress();

  if (result._tag === "Failure") {
    if (isAtomCommandInterrupted(result)) return toastManager.close(toastId);
    toastManager.update(
      toastId,
      stackedThreadToast({
        type: "error",
        title: m(msg("The branch could not be finished")),
        description: toBranchActionErrorMessage(squashAtomCommandFailure(result), m),
        timeout: 0,
        actionProps: {
          children: m(msg("Ask the agent")),
          onClick: () => {
            toastManager.close(toastId);
            void askAgentToFinish(thread);
          },
        },
      }),
    );
    return;
  }

  const { toast } = result.value;
  const url = result.value.pr.url ?? thread.status.pr?.url;
  const waitsForMerge = thread.closing === "settle" && thread.settlesOnMerge && url !== undefined;
  toastManager.update(
    toastId,
    stackedThreadToast({
      type: "success",
      title: toast.title,
      description: waitsForMerge
        ? m(msg("The thread settles by itself once this merges."))
        : toast.description,
      timeout: SUCCESS_TIMEOUT_MS,
      ...(url === undefined
        ? {}
        : {
            actionProps: {
              children: m(msg({ context: "verb, opens a pull request" })`Open`),
              onClick: (event) => void openPullRequest(event, url, threadRef),
            },
          }),
    }),
  );
  if (!waitsForMerge) await closeThread(thread);
}

export async function askAgentToFinish(thread: UnfinishedThread) {
  const m = await getMessages();
  const { threadRef } = thread;
  const shell = readThreadShell(threadRef);
  if (shell === null) return;
  const result = await runAtomCommand(
    appAtomRegistry,
    threadEnvironment.startTurn,
    {
      environmentId: threadRef.environmentId,
      input: {
        threadId: threadRef.threadId,
        message: {
          messageId: newMessageId(),
          role: "user",
          text: finishBranchPrompt(thread.status),
          attachments: [],
        },
        modelSelection: shell.modelSelection,
        runtimeMode: shell.runtimeMode,
        interactionMode: shell.interactionMode,
        createdAt: new Date().toISOString(),
      },
    },
    { reportFailure: false },
  );
  if (result._tag === "Success" || isAtomCommandInterrupted(result)) return;
  toastManager.add(
    stackedThreadToast({
      type: "error",
      title: m(msg("The agent could not start")),
      description:
        thrownErrorMessage(squashAtomCommandFailure(result), m) ?? m(msg("An error occurred.")),
    }),
  );
}
