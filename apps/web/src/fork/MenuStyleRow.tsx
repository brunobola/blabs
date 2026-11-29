import { useGT, useMessages } from "gt-react";

import { SettingsRow } from "~/components/settings/settingsLayout";
import { useSearchableSetting } from "~/components/settings/settingsSearch";
import {
  useScopedSettings,
  useUpdateScopedSettings,
} from "~/components/settings/useScopedSettings";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { isElectron } from "~/env";
import {
  MENU_STYLE_LABELS,
  MENU_STYLES,
  menuStyleOf,
  themedContextMenusFor,
  type MenuStyle,
} from "./menuStyle.logic";

/** Fork-only. Desktop menus are native by default; the web always draws its own. */
export function MenuStyleRow() {
  const searchableSetting = useSearchableSetting();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  const gt = useGT();
  const m = useMessages();
  if (!isElectron) return null;
  const style = menuStyleOf(settings.themedContextMenus);
  return (
    <SettingsRow
      {...searchableSetting("menu-style")}
      devicePreference
      description={gt(
        "How right-click menus look. Native uses your system's menus, with icons. In-app draws them inside the app, so they follow your theme.",
      )}
      control={
        <Select
          value={style}
          onValueChange={(next) => {
            if (next !== null) updateSettings({ themedContextMenus: themedContextMenusFor(next) });
          }}
        >
          <SelectTrigger size="sm" className="w-full sm:w-40" aria-label={gt("Menu style")}>
            <SelectValue>{(value: MenuStyle) => m(MENU_STYLE_LABELS[value])}</SelectValue>
          </SelectTrigger>
          <SelectPopup align="end" alignItemWithTrigger={false}>
            {MENU_STYLES.map((option) => (
              <SelectItem key={option} hideIndicator value={option}>
                {m(MENU_STYLE_LABELS[option])}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      }
    />
  );
}
