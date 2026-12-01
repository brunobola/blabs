import { msg, useMessages } from "gt-react";

import "./modelPicker.css";

// Fork-only. Says what the selected reasoning level trades off, under the levels. The provider's
// own description wins; these cover the common levels that come without one.
const LEVEL_DESCRIPTIONS: Readonly<Record<string, string>> = {
  none: msg("No extra thinking · quickest", { $context: "reasoning effort level description" }),
  minimal: msg("Barely thinks · very fast", { $context: "reasoning effort level description" }),
  low: msg("Fastest replies · fewest tokens", { $context: "reasoning effort level description" }),
  medium: msg("Balanced · a good default", { $context: "reasoning effort level description" }),
  high: msg("Thinks longer · for harder tasks", { $context: "reasoning effort level description" }),
  xhigh: msg("Deep reasoning · slower", { $context: "reasoning effort level description" }),
  max: msg("Maximum depth · slow, uses the most tokens", {
    $context: "reasoning effort level description",
  }),
  ultra: msg("Longest thinking · use sparingly", {
    $context: "reasoning effort level description",
  }),
};

function effortLevelDescriptionMessage(levelId: string): string | null {
  return LEVEL_DESCRIPTIONS[levelId.toLowerCase()] ?? null;
}

export function EffortDescription(props: {
  levelId: string | undefined;
  providerDescription: string | undefined;
}) {
  const m = useMessages();
  const fallback = props.levelId ? effortLevelDescriptionMessage(props.levelId) : null;
  const text = props.providerDescription ?? (fallback ? m(fallback) : null);
  if (!text) return null;
  return (
    <p
      data-blabs-effort-description=""
      aria-live="polite"
      className="px-2 pt-1 pb-0.5 text-muted-foreground text-xs leading-snug"
    >
      {text}
    </p>
  );
}
