import type { SVGProps } from "react";

import { cn } from "~/lib/utils";
import { BLABS_APP_NAME } from "./blabs";

// BolaLabs lime, as in the app icon. A brand mark keeps its colour in every theme.
const BLABS_LIME = "#7FC528";

/** The Blabs "b" under its ball, drawn like assets/fork/blabs-icon.svg. `accent` paints the ball lime. */
export function BlabsMark({
  accent = false,
  ...props
}: SVGProps<SVGSVGElement> & { readonly accent?: boolean }) {
  return (
    <svg {...props} viewBox="278 160 468 694" xmlns="http://www.w3.org/2000/svg">
      <path fill="currentColor" d="M286 360H422V620H286Z" />
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M286 620a226 226 0 1 0 452 0a226 226 0 1 0 -452 0ZM422 620a90 90 0 1 0 180 0a90 90 0 1 0 -180 0Z"
      />
      <circle cx="354" cy="236" r="68" fill={accent ? BLABS_LIME : "currentColor"} />
    </svg>
  );
}

/** The app name with its mark, where the official app shows the T3 wordmark and "Code". */
export function BlabsWordmark({ className }: { readonly className?: string }) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5 tracking-tight", className)}>
      <BlabsMark accent aria-hidden className="h-[1.1em] w-auto shrink-0" />
      <span className="truncate">{BLABS_APP_NAME}</span>
    </span>
  );
}
