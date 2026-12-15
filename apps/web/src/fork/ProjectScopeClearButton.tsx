import { T, useGT } from "gt-react";
import { XIcon } from "lucide-react";

import { SidebarHeaderIconButton } from "../components/sidebar/SidebarThreadHeader";

/**
 * One click back to every project, beside the project filter it clears. Upstream clears only from
 * inside the picker ("All projects"). Shown while a filter is on; themes find it by its data attribute.
 */
export function ProjectScopeClearButton({
  active,
  onClear,
}: {
  readonly active: boolean;
  readonly onClear: () => void;
}) {
  const gt = useGT();
  if (!active) return null;
  return (
    <SidebarHeaderIconButton
      label={gt`All projects`}
      tooltip={<T>Show all projects</T>}
      data-project-scope-clear=""
      onClick={onClear}
    >
      <XIcon />
    </SidebarHeaderIconButton>
  );
}
