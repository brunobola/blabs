import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { useGT, useMessages } from "gt-react";
import { CheckIcon, CircleCheckIcon, PinIcon, Trash2Icon, type LucideIcon } from "lucide-react";

import { SettingsRow } from "~/components/settings/settingsLayout";
import { useSearchableSetting } from "~/components/settings/settingsSearch";
import {
  useScopedSettings,
  useUpdateScopedSettings,
} from "~/components/settings/useScopedSettings";
import { RadioGroup } from "~/components/ui/radio-group";
import { isElectron } from "~/env";
import { cn, isMacPlatform, isWindowsPlatform } from "~/lib/utils";
import {
  MENU_STYLE_LABELS,
  MENU_STYLES,
  menuStyleOf,
  themedContextMenusFor,
  type MenuStyle,
} from "./menuStyle.logic";
import "./menuStyle.css";

interface PreviewRow {
  readonly icon: LucideIcon;
  readonly label: string;
  readonly destructive?: boolean;
}

// A still drawing of a thread menu in each style. Native mirrors what Windows draws (menuStyle.css):
// grey icons, no red Delete. macOS native menus keep their own look, so they show no icons.
function MenuPreview({ style, rows }: { style: MenuStyle; rows: readonly PreviewRow[] }) {
  const native = style === "native";
  const showIcons = !native || !isMacPlatform(navigator.platform);
  return (
    <div
      aria-hidden
      {...(native ? { "data-blabs-native-menu": "" } : {})}
      className={cn(
        "pointer-events-none w-full max-w-52 select-none p-1 text-xs leading-5",
        native
          ? "rounded-md shadow-sm"
          : "dropdown-glass rounded-lg text-popover-foreground shadow-md",
      )}
    >
      {rows.map(({ icon: Icon, label, destructive }, index) => (
        <div
          key={label}
          {...(native && index === 0 ? { "data-preview-active": "" } : {})}
          className={cn(
            "flex items-center gap-2 rounded-sm",
            native ? "px-2.5 py-1.5" : "px-2 py-1",
            !native && index === 0 && "bg-accent",
            !native && destructive && "text-destructive-foreground",
          )}
        >
          {showIcons ? (
            <Icon
              {...(native ? { "data-preview-icon": "" } : {})}
              className={cn(
                "size-3.5 shrink-0",
                !native && !destructive && "text-muted-foreground",
              )}
            />
          ) : null}
          <span className="truncate">{label}</span>
        </div>
      ))}
    </div>
  );
}

/** Fork-only. Desktop menus are native by default; the web always draws its own. */
export function MenuStyleRow() {
  const searchableSetting = useSearchableSetting();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  const gt = useGT();
  const m = useMessages();
  if (!isElectron) return null;
  const style = menuStyleOf(settings.themedContextMenus);
  const windows = isWindowsPlatform(navigator.platform);
  const rows: readonly PreviewRow[] = [
    { icon: PinIcon, label: gt`Pin thread` },
    { icon: CircleCheckIcon, label: gt`Settle thread` },
    {
      icon: Trash2Icon,
      label: gt({ context: "verb, delete the thread" })`Delete`,
      destructive: true,
    },
  ];
  const details: Record<MenuStyle, string> = {
    native: isMacPlatform(navigator.platform)
      ? gt`Your system's own menus.`
      : windows
        ? gt`Your system's menus, with icons. Text editing and the Alt menu get them too.`
        : gt`Your system's menus, with icons.`,
    "in-app": gt`Drawn inside the app, so they follow your theme and text size.`,
  };
  return (
    <SettingsRow
      {...searchableSetting("menu-style")}
      devicePreference
      description={gt`How right-click menus look on this device.`}
    >
      <RadioGroup
        aria-label={gt`Menu style`}
        value={style}
        onValueChange={(value) => {
          const next = MENU_STYLES.find((option) => option === value);
          if (next !== undefined && next !== style) {
            updateSettings({ themedContextMenus: themedContextMenusFor(next) });
          }
        }}
        className="mb-3 grid grid-cols-1 sm:grid-cols-2"
      >
        {MENU_STYLES.map((option) => (
          <RadioPrimitive.Root
            key={option}
            value={option}
            className="group relative flex cursor-pointer flex-col gap-3 rounded-lg bg-card p-3 text-left outline-none ring-1 ring-black/5 hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-checked:bg-primary/8 data-checked:ring-2 data-checked:ring-inset data-checked:ring-primary data-checked:hover:bg-primary/8 dark:bg-white/3 dark:ring-white/5 dark:hover:bg-white/5 dark:data-checked:bg-primary/15 dark:data-checked:ring-primary dark:data-checked:hover:bg-primary/15"
          >
            <span className="flex items-start gap-2">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-foreground">
                  {m(MENU_STYLE_LABELS[option])}
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                  {details[option]}
                </span>
              </span>
              <RadioPrimitive.Indicator
                className="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
                aria-hidden
              >
                <CheckIcon className="size-3.5 shrink-0" />
              </RadioPrimitive.Indicator>
            </span>
            <MenuPreview style={option} rows={rows} />
          </RadioPrimitive.Root>
        ))}
      </RadioGroup>
    </SettingsRow>
  );
}
