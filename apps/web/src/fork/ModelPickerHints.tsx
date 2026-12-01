import { useAtomValue } from "@effect/atom-react";
import type { ResolvedKeybindingsConfig } from "@t3tools/contracts";
import { useGT } from "gt-react";

import { Kbd } from "~/components/ui/kbd";
import { shortcutLabelForCommand } from "~/keybindings";
import { primaryServerKeybindingsAtom } from "~/state/server";
import "./modelPicker.css";

const MAX_PROVIDER_KEYS_LENGTH = 10;

/**
 * Fork-only. The model picker's keyboard hints, from the real keybindings and translated. It
 * replaces the BolaLabs theme's fixed English line, which a fork stylesheet hides beside this one.
 */
export function ModelPickerHints(props: {
  keybindings?: ResolvedKeybindingsConfig | undefined;
  /** The effort column sits beside the list, so Right moves into it. */
  docked: boolean;
  /** Several models can be picked at once, so Shift+Enter adds one. */
  multiple: boolean;
}) {
  const gt = useGT();
  const serverKeybindings = useAtomValue(primaryServerKeybindingsAtom);
  const keybindings = props.keybindings ?? serverKeybindings;
  const pickerContext = {
    platform: navigator.platform,
    context: { terminalFocus: false, terminalOpen: false, modelPickerOpen: true },
  };
  const previous = shortcutLabelForCommand(
    keybindings,
    "modelPicker.previousProvider",
    pickerContext,
  );
  const next = shortcutLabelForCommand(keybindings, "modelPicker.nextProvider", pickerContext);
  const hints: ReadonlyArray<{ keys: ReadonlyArray<string>; label: string }> = [
    { keys: ["↑", "↓"], label: gt("Move", { $context: "keyboard hint: move the highlight" }) },
    { keys: ["↵"], label: gt("Choose", { $context: "keyboard hint: pick the highlighted model" }) },
    ...(props.multiple
      ? [{ keys: ["⇧", "↵"], label: gt("Add", { $context: "keyboard hint: add another model" }) }]
      : []),
    ...(props.docked
      ? [{ keys: ["→"], label: gt("Effort", { $context: "keyboard hint: go to effort levels" }) }]
      : []),
    // Long chords such as Ctrl+Shift+Up would not fit on one line beside the other hints.
    ...(previous && next && previous.length + next.length <= MAX_PROVIDER_KEYS_LENGTH
      ? [
          {
            keys: [previous, next],
            label: gt("Provider", { $context: "keyboard hint: switch provider tab" }),
          },
        ]
      : []),
    { keys: ["Esc"], label: gt("Close", { $context: "keyboard hint: close the picker" }) },
  ];
  return (
    <div
      data-blabs-picker-hints=""
      // Touch screens have no keys to hint at.
      className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/70 px-3 py-1.5 text-muted-foreground text-xs pointer-coarse:hidden"
    >
      {hints.map((hint) => (
        <span key={hint.label} className="inline-flex items-center gap-1">
          {hint.keys.map((key) => (
            <Kbd key={key}>{key}</Kbd>
          ))}
          <span>{hint.label}</span>
        </span>
      ))}
    </div>
  );
}
