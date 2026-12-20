import { useAtomValue } from "@effect/atom-react";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { PinIcon } from "lucide-react";
import { type ReactNode, type WheelEvent, useEffect, useEffectEvent, useRef } from "react";

import { useSortedProjectGroups } from "~/components/CommandPaletteLookups";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { openCommandPalette } from "~/commandPaletteBus";
import { cn } from "~/lib/utils";
import { useEnvironments } from "~/state/environments";
import { useQuietThreadShellSelector } from "~/state/entities";
import { environmentThreadShells } from "~/state/threads";
import { buildThreadRouteParams, resolveThreadRouteRef } from "~/threadRoutes";
import { useUiStateStore } from "~/uiStateStore";
import { registerCommands } from "~/shortcuts/dispatcher";
import {
  activeSwitcherKey,
  parseProjectActivity,
  projectActivityKey,
  stepSwitcher,
  swipeStep,
  type SwitcherProject,
  switcherProjects,
} from "./projectSwitcher.logic";

// Fork-only (Blabs). Pinned projects in the status bar: a click, Ctrl+Shift+PageUp/PageDown or a
// sideways swipe over the strip scopes the sidebar to one project and opens its thread.

const SWIPE_COOLDOWN_MS = 350;

export function ProjectSwitcher() {
  const gt = useGT();
  const navigate = useNavigate();
  const { environments } = useEnvironments();
  const projects = switcherProjects(
    useSortedProjectGroups(
      new Map(environments.map((environment) => [environment.environmentId, environment.label])),
    ),
  );
  const activity = parseProjectActivity(
    useAtomValue(environmentThreadShells.quietThreadShellsAtom, (threads) =>
      projectActivityKey(threads, projects),
    ),
  );
  const scopeKeys = useUiStateStore((store) => store.sidebarProjectScopeKeys);
  const setScopeKeys = useUiStateStore((store) => store.setSidebarProjectScopeKeys);
  const active = activeSwitcherKey(projects, scopeKeys);
  const openProjectKey = useQuietThreadShellSelector(
    resolveThreadRouteRef(useParams({ strict: false })),
    (thread) => (thread ? `${thread.environmentId}\u0000${thread.projectId}` : null),
  );

  const switchTo = (key: string | null) => {
    setScopeKeys(key === null ? [] : [key]);
    if (key === null) return;
    const project = projects.find((entry) => entry.key === key);
    // Already in one of its threads: scoping is the whole switch.
    if (!project || (openProjectKey && project.memberKeys.includes(openProjectKey))) return;
    const target = activity[key]?.open;
    if (target) {
      void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(target) });
    }
  };

  // Read at key time, so the shortcut always steps from what the strip shows now.
  const onShortcut = useEffectEvent((event: KeyboardEvent): boolean => {
    if (!event.ctrlKey || !event.shiftKey || event.altKey || event.metaKey) return false;
    if (event.key !== "PageDown" && event.key !== "PageUp") return false;
    if (projects.length === 0) return false;
    event.preventDefault();
    switchTo(stepSwitcher(projects, active, event.key === "PageDown" ? 1 : -1));
    return true;
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers a global keyboard shortcut with the app's shortcut dispatcher for as long as the strip is shown
  useEffect(() => registerCommands({}, { onKeyDown: (event) => onShortcut(event) }), []);

  const lastSwipe = useRef(0);
  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    const step = swipeStep(event.deltaX, event.deltaY, event.shiftKey);
    if (step === 0 || event.timeStamp - lastSwipe.current < SWIPE_COOLDOWN_MS) return;
    lastSwipe.current = event.timeStamp;
    switchTo(stepSwitcher(projects, active, step));
  };

  if (projects.length === 0) {
    return (
      <StripButton
        tooltip={gt`Pin projects to switch between them here. Pin one from the project menu or the command palette.`}
        onClick={() => openCommandPalette()}
        className="text-muted-foreground"
      >
        <PinIcon aria-hidden className="size-3 shrink-0" />
        {gt`Pin projects`}
      </StripButton>
    );
  }

  return (
    <div
      role="group"
      aria-label={gt`Pinned projects`}
      className="flex min-w-0 shrink items-center gap-0.5 overflow-hidden"
      onWheel={onWheel}
    >
      {projects.map((project) => (
        <ProjectChip
          key={project.key}
          project={project}
          active={project.key === active}
          needsYou={activity[project.key]?.needsYou ?? 0}
          working={activity[project.key]?.working ?? 0}
          onClick={() => switchTo(project.key === active ? null : project.key)}
        />
      ))}
    </div>
  );
}

function ProjectChip({
  project,
  active,
  needsYou,
  working,
  onClick,
}: {
  project: SwitcherProject;
  active: boolean;
  needsYou: number;
  working: number;
  onClick: () => void;
}) {
  const gt = useGT();
  const tooltip = [
    project.label,
    needsYou > 0 ? gt`${{ count: needsYou }} waiting for you` : null,
    working > 0 ? gt`${{ count: working }} working` : null,
    active
      ? gt`Click to show all projects`
      : gt`Click to switch · Ctrl+Shift+PageUp/PageDown or swipe sideways to step`,
  ]
    .filter(Boolean)
    .join("\n");
  return (
    <StripButton
      tooltip={tooltip}
      onClick={onClick}
      aria-pressed={active}
      className={cn(active && "bg-sidebar-row-active text-foreground")}
    >
      <span
        aria-hidden
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          needsYou > 0 ? "bg-warning" : working > 0 ? "bg-foreground/60" : "bg-foreground/20",
        )}
      />
      <span className="max-w-28 truncate">{project.label}</span>
    </StripButton>
  );
}

function StripButton({
  children,
  tooltip,
  onClick,
  className,
  ...rest
}: {
  children: ReactNode;
  tooltip: string;
  onClick: () => void;
  className?: string;
  "aria-pressed"?: boolean;
}) {
  return (
    <SharedTooltipTrigger
      side="top"
      label={tooltip}
      className="whitespace-pre-wrap"
      render={
        <button
          type="button"
          onClick={onClick}
          aria-pressed={rest["aria-pressed"]}
          className={cn(
            "inline-flex h-5 min-w-0 shrink-0 items-center gap-1.5 rounded-sm px-1.5 outline-none hover:bg-sidebar-row-hover hover:text-foreground focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring",
            className,
          )}
        >
          {children}
        </button>
      }
    />
  );
}
