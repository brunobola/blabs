import { lazy, Suspense } from "react";

import { DialogWindow } from "~/components/DialogWindow";
import { answerUnfinishedThreads, useUnfinishedThreads } from "./unfinishedWork";

const LazyUnfinishedWorkDialog = lazy(() =>
  import("./UnfinishedWorkDialog").then((module) => ({ default: module.UnfinishedWorkDialog })),
);

export function UnfinishedWorkDialogHost() {
  const used = useUnfinishedThreads((state) => state.used);
  const open = useUnfinishedThreads((state) => state.threads.length > 0);
  if (!used) return null;
  return (
    <DialogWindow open={open} onWindowClosed={() => answerUnfinishedThreads(false)}>
      <Suspense fallback={null}>
        <LazyUnfinishedWorkDialog />
      </Suspense>
    </DialogWindow>
  );
}
