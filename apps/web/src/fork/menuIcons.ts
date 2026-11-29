import type { ContextMenuItem } from "@t3tools/contracts";

import { isBlabsDesktop } from "./blabs";

// Fork-only. Upstream leaves the sidebar's multi-select and project folder menus without icons.
// Values are icon names from contextMenuFallback.ts, which both the in-app menu and the native
// menu (rasterized in localApi.ts) draw, so upstream's menu builders stay untouched.
const MENU_ITEM_ICONS: ReadonlyMap<string, string> = new Map([
  ["new-thread", "message-square-plus"],
  ["copy-path", "copy"],
  ["pin", "pin"],
  ["unpin", "pin-off"],
  ["settle", "circle-check"],
  ["unsettle", "circle-check"],
  ["snooze", "clock"],
  ["unsnooze", "clock"],
  ["regenerate-title", "refresh-cw"],
  ["mark-unread", "mail-open"],
  ["delete", "trash"],
]);

// Checkable items draw their check where an icon would go, and headers have no icon slot.
const takesIcon = (item: ContextMenuItem<string>) =>
  item.header !== true && typeof item.checked !== "boolean";
const hasIcon = (item: ContextMenuItem<string>) =>
  item.icon !== undefined || item.iconImage !== undefined;

/**
 * Adds the missing icons of one menu level only when that leaves no item in it without one, so a
 * menu with unknown items keeps upstream's look instead of half its rows gaining icons.
 */
export function withForkMenuIcons<T extends string>(
  items: readonly ContextMenuItem<T>[],
  enabled = isBlabsDesktop,
): readonly ContextMenuItem<T>[] {
  if (!enabled) return items;
  const fill = items.every(
    (item) => !takesIcon(item) || hasIcon(item) || MENU_ITEM_ICONS.has(item.id),
  );
  return items.map((item) => {
    const children = item.children ? withForkMenuIcons(item.children, true) : undefined;
    const icon =
      fill && takesIcon(item) && !hasIcon(item) ? MENU_ITEM_ICONS.get(item.id) : undefined;
    return {
      ...item,
      ...(children ? { children } : {}),
      ...(icon ? { icon } : {}),
    };
  });
}
