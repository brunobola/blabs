import type { ServerProvider } from "@t3tools/contracts";
import { formatDuration } from "@t3tools/shared/usageLimitsCopy";
import { useGT, useMessages } from "gt-react";
import type { CSSProperties } from "react";

import { useNowMinute } from "~/hooks/useNowMinute";
import { cn } from "~/lib/utils";
import { isBlabsDesktop } from "./blabs";
import { type ProviderUsage, type StatusTone, tightestUsage } from "./statusBar.logic";

// Fork-only (Blabs). Usage left per account, on the model picker's provider rail. It reads the
// provider snapshot the picker already has: no request, and static, so nothing repaints.

const RING_TONE: Record<StatusTone, string> = {
  ok: "text-success",
  idle: "text-foreground/45",
  busy: "text-foreground/60",
  warning: "text-warning",
  error: "text-destructive",
};

export function ProviderUsageRing({ provider }: { readonly provider: ServerProvider }) {
  const usage = isBlabsDesktop ? tightestUsage(provider) : null;
  if (usage === null) return null;
  return (
    <svg
      aria-hidden
      viewBox="0 0 36 36"
      data-blabs-usage-ring={usage.tone}
      style={{ "--blabs-usage-left": usage.left } as CSSProperties}
      className={cn(
        "pointer-events-none absolute inset-0 z-20 m-auto size-8 -rotate-90",
        RING_TONE[usage.tone],
      )}
    >
      <circle cx="18" cy="18" r="16" fill="none" strokeWidth="2" className="stroke-foreground/12" />
      <circle
        cx="18"
        cy="18"
        r="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray={`${Math.max(usage.left, 1)} 100`}
      />
    </svg>
  );
}

/** Lines for the rail tooltip. Mounted only while the tooltip is open, so the clock ticks only then. */
export function ProviderUsageTooltipLines({ provider }: { readonly provider: ServerProvider }) {
  const usage = isBlabsDesktop ? tightestUsage(provider) : null;
  if (usage === null) return null;
  return <UsageLines windows={usage.windows} />;
}

function UsageLines({ windows }: { readonly windows: ProviderUsage["windows"] }) {
  const gt = useGT();
  const m = useMessages();
  const now = Date.parse(`${useNowMinute()}:00Z`);
  return (
    <span className="mt-0.5 block whitespace-pre-line text-muted-foreground">
      {windows
        .map((window) => {
          const at = window.resetsAt ? Date.parse(window.resetsAt) : Number.NaN;
          const reset = at > now ? formatDuration(at - now, m) : null;
          return [
            gt`${{ window: window.label }}: ${{ percent: window.left }}% left`,
            reset ? gt`resets in ${{ duration: reset }}` : null,
          ]
            .filter(Boolean)
            .join(" · ");
        })
        .join("\n")}
    </span>
  );
}
