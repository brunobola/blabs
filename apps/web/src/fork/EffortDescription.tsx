import { msg, useMessages, type Msg } from "gt-react";

import "./modelPicker.css";

// Fork-only. Says what the selected reasoning level trades off, under the levels. The provider's
// own description wins; these cover the common levels that come without one.
const LEVEL_DESCRIPTIONS: Readonly<Record<string, string | Msg>> = {
  none: msg({ context: "reasoning effort level description" })`No extra thinking · quickest`,
  minimal: msg({ context: "reasoning effort level description" })`Barely thinks · very fast`,
  low: msg({ context: "reasoning effort level description" })`Fastest replies · fewest tokens`,
  medium: msg({ context: "reasoning effort level description" })`Balanced · a good default`,
  high: msg({ context: "reasoning effort level description" })`Thinks longer · for harder tasks`,
  xhigh: msg({ context: "reasoning effort level description" })`Deep reasoning · slower`,
  max: msg({
    context: "reasoning effort level description",
  })`Maximum depth · slow, uses the most tokens`,
  ultra: msg({ context: "reasoning effort level description" })`Longest thinking · use sparingly`,
};

function effortLevelDescriptionMessage(levelId: string): string | Msg | null {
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
