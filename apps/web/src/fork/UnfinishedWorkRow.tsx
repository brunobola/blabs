import { useGT } from "gt-react";

import { SettingsRow } from "~/components/settings/settingsLayout";
import { useSearchableSetting } from "~/components/settings/settingsSearch";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { useUnfinishedWorkMode } from "./unfinishedWork";
import type { UnfinishedWorkMode } from "./unfinishedWork.logic";

/** Fork-only. Stored on this device, like the status bar. */
export function UnfinishedWorkRow() {
  const searchableSetting = useSearchableSetting();
  const [mode, setMode] = useUnfinishedWorkMode();
  const gt = useGT();
  const labels: Record<UnfinishedWorkMode, string> = {
    off: gt({ context: "option state" })`Off`,
    worktrees: gt`Threads in a worktree`,
    all: gt`All threads`,
  };
  return (
    <SettingsRow
      {...searchableSetting("unfinished-work")}
      devicePreference
      description={gt`Before a thread is settled or archived, ask if its branch has files not committed, commits not pushed or no pull request. Git is only read at that moment.`}
      control={
        <Select value={mode} onValueChange={(value) => setMode(value as UnfinishedWorkMode)}>
          <SelectTrigger size="sm" aria-label={gt`Unfinished branches`}>
            <SelectValue>{labels[mode]}</SelectValue>
          </SelectTrigger>
          <SelectPopup align="end" alignItemWithTrigger={false}>
            {(["off", "worktrees", "all"] as const).map((value) => (
              <SelectItem hideIndicator key={value} value={value}>
                {labels[value]}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      }
    />
  );
}
