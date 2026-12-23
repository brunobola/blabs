import { scopedThreadKey, scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import {
  AuthOrchestrationOperateScope,
  isListedThreadLineage,
  type ScopedThreadRef,
  type VcsStatusResult,
} from "@t3tools/contracts";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { create } from "zustand";

import { readLocalStorageValue, useLocalStorage } from "../hooks/useLocalStorage";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { readProject, readThreadShell, readThreadShells } from "../state/entities";
import { environmentServerConfigsAtom } from "../state/server";
import { readEnvironmentScope } from "../state/session";
import { vcsEnvironment } from "../state/vcs";
import { isBlabsDesktop } from "./blabs";
import { findUnfinishedWork, isPlainlyFinished, UnfinishedWorkMode } from "./unfinishedWork.logic";

// Fork-only (Blabs). Asks before a thread with unfinished Git work is settled or archived. Git is
// read once, at that moment: no polling, no subscription and nothing on the sidebar rows.

const MODE_KEY = "blabs:unfinished-work";
const DEFAULT_MODE: UnfinishedWorkMode = isBlabsDesktop ? "worktrees" : "off";
const LOCAL_READ_TIMEOUT_MS = 4_000;
const REMOTE_READ_TIMEOUT_MS = 20_000;
/** How long a clean branch may wait on the remote before the dialog says what it is doing. */
const QUIET_REMOTE_MS = 1_200;

export const useUnfinishedWorkMode = () =>
  useLocalStorage(MODE_KEY, DEFAULT_MODE, UnfinishedWorkMode);

export type ThreadClosing = "settle" | "archive";

export interface UnfinishedThread {
  readonly key: string;
  readonly threadRef: ScopedThreadRef;
  readonly title: string;
  readonly cwd: string;
  readonly closing: ThreadClosing;
  readonly status: VcsStatusResult;
  /** Pushes and pull requests are unknown while the remote is read, and stay so if that fails. */
  readonly remote: "reading" | "known" | "unknown";
  /** The server settles this thread by itself once its pull request merges. */
  readonly settlesOnMerge: boolean;
  /** Closes the thread later without asking again. */
  readonly close: () => Promise<unknown>;
  readonly answer: (proceed: boolean) => void;
}

export const useUnfinishedThreads = create<{
  readonly threads: ReadonlyArray<UnfinishedThread>;
  /** Stays true after the first question, so the dialog loads once and can animate out. */
  readonly used: boolean;
}>(() => ({ threads: [], used: false }));

export function answerUnfinishedThreads(proceed: boolean) {
  for (const thread of useUnfinishedThreads.getState().threads) thread.answer(proceed);
}

const upsert = (thread: UnfinishedThread) =>
  useUnfinishedThreads.setState(({ threads }) => ({
    used: true,
    threads: threads.some((entry) => entry.key === thread.key)
      ? threads.map((entry) => (entry.key === thread.key ? thread : entry))
      : [...threads, thread],
  }));

const remove = (key: string) =>
  useUnfinishedThreads.setState(({ threads }) => ({
    threads: threads.filter((entry) => entry.key !== key),
  }));

const threadCwd = (thread: EnvironmentThreadShell) =>
  thread.worktreePath ??
  readProject(scopeProjectRef(thread.environmentId, thread.projectId))?.workspaceRoot ??
  null;

/** Checks in progress, in the order they started; closing several threads starts them together. */
const checks = new Map<string, Promise<boolean>>();
let localReads: Promise<unknown> = Promise.resolve();

function anotherThreadKeepsCheckout(thread: EnvironmentThreadShell, key: string, cwd: string) {
  const started = [...checks.keys()];
  const position = started.indexOf(key);
  return readThreadShells().some((other) => {
    if (
      other.environmentId !== thread.environmentId ||
      other.id === thread.id ||
      other.settledOverride === "settled" ||
      other.archivedAt !== null ||
      !isListedThreadLineage(other.lineage) ||
      threadCwd(other) !== cwd
    )
      return false;
    // Closing together: the first one asks for the checkout they share.
    const otherPosition = started.indexOf(scopedThreadKey({ ...other, threadId: other.id }));
    return otherPosition < 0 || otherPosition < position;
  });
}

function settlesOnMerge(thread: EnvironmentThreadShell): boolean {
  const settings = appAtomRegistry
    .get(environmentServerConfigsAtom)
    .get(thread.environmentId)?.settings;
  return (
    settings !== undefined &&
    resolveProjectSettings(settings, thread.projectId).settings.sidebarAutoSettleOnMerge &&
    thread.autoSettleDisabledAt == null &&
    thread.pinnedAt == null &&
    thread.settledOverride !== "active"
  );
}

async function readStatus(
  thread: EnvironmentThreadShell,
  cwd: string,
  scope: "local" | "remote",
): Promise<VcsStatusResult | null> {
  const target = { environmentId: thread.environmentId, input: { cwd, omitResult: false } };
  const result = await runAtomCommand(
    appAtomRegistry,
    scope === "local" ? vcsEnvironment.refreshLocalStatusForPicker : vcsEnvironment.refreshStatus,
    target,
    {
      reportFailure: false,
      signal: AbortSignal.timeout(
        scope === "local" ? LOCAL_READ_TIMEOUT_MS : REMOTE_READ_TIMEOUT_MS,
      ),
    },
  );
  return result._tag === "Success" && !("omitted" in result.value) ? result.value : null;
}

/** Resolves to whether the close goes on. Any read that fails lets it: this never traps a thread. */
async function check(
  thread: EnvironmentThreadShell,
  input: { key: string; cwd: string; threadRef: ScopedThreadRef; closing: ThreadClosing },
  close: () => Promise<unknown>,
): Promise<boolean> {
  // Every thread closed in the same click registers first.
  await Promise.resolve();
  if (anotherThreadKeepsCheckout(thread, input.key, input.cwd)) return true;

  const localRead = readStatus(thread, input.cwd, "local");
  localReads = Promise.all([localReads, localRead]).then(() => undefined);
  const local = await localRead;
  if (local === null || isPlainlyFinished(local)) return true;

  const remoteRead = readStatus(thread, input.cwd, "remote");
  let answered = false;
  const answer = Promise.withResolvers<boolean>();
  const show = (status: VcsStatusResult, remote: UnfinishedThread["remote"]) => {
    if (answered) return;
    upsert({
      ...input,
      title: thread.title,
      status,
      remote,
      settlesOnMerge: settlesOnMerge(thread),
      close,
      answer: (proceed) => {
        answered = true;
        remove(input.key);
        answer.resolve(proceed);
      },
    });
  };

  if (local.hasWorkingTreeChanges) {
    // Threads closed together appear in the dialog together.
    await localReads;
    show(local, "reading");
  } else {
    const quiet = new Promise<"slow">((resolve) => setTimeout(resolve, QUIET_REMOTE_MS, "slow"));
    if ((await Promise.race([remoteRead, quiet])) === "slow") show(local, "reading");
  }

  void remoteRead.then((remote) => {
    if (answered) return;
    const status = remote ?? local;
    if (findUnfinishedWork(status, remote !== null) !== null)
      return show(status, remote === null ? "unknown" : "known");
    answered = true;
    remove(input.key);
    answer.resolve(true);
  });
  return answer.promise;
}

/**
 * Null when there is nothing to check, so a close that never needed this stays synchronous.
 * `close` must close the thread without calling this again.
 */
export function confirmUnfinishedWork(
  closing: ThreadClosing,
  threadRef: ScopedThreadRef,
  close: () => Promise<unknown>,
): Promise<boolean> | null {
  const mode = readLocalStorageValue(MODE_KEY, DEFAULT_MODE, UnfinishedWorkMode);
  if (mode === "off") return null;
  const thread = readThreadShell(threadRef);
  if (
    thread === null ||
    thread.settledOverride === "settled" ||
    (mode === "worktrees" && thread.worktreePath === null) ||
    !isListedThreadLineage(thread.lineage) ||
    !readEnvironmentScope(threadRef.environmentId, AuthOrchestrationOperateScope)
  )
    return null;
  const cwd = threadCwd(thread);
  if (cwd === null) return null;
  const key = scopedThreadKey(threadRef);
  const running = checks.get(key);
  // A second close of a thread already being asked about is the same question.
  if (running) return running;
  const result = check(thread, { key, cwd, threadRef, closing }, close).finally(() =>
    checks.delete(key),
  );
  checks.set(key, result);
  return result;
}
