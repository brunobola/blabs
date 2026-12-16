import type { ContextMenuItem } from "@t3tools/contracts";

import { isBlabsDesktop } from "./blabs";

// Fork-only. Upstream leaves many context menus without icons (multi-select, project folder,
// files and links, terminal, panel tabs, media, archived threads).
// Values are icon names from contextMenuFallback.ts, which both the in-app menu and the native
// menu (rasterized in localApi.ts) draw, so upstream's menu builders stay untouched.
export const MENU_ITEM_ICONS: ReadonlyMap<string, string> = new Map([
  ["new-thread", "message-square-plus"],
  ["copy-path", "folder"],
  ["pin", "pin"],
  ["unpin", "pin-off"],
  ["settle", "circle-check"],
  ["unsettle", "circle-check"],
  ["snooze", "clock"],
  ["unsnooze", "clock"],
  ["regenerate-title", "refresh-cw"],
  ["mark-unread", "mail-open"],
  ["delete", "trash"],
  // The sidebar thread menu, which upstream draws as text only; icons follow its header menu.
  ["organize", "list-tree"],
  ["group", "list-tree"],
  ["groups", "list-tree"],
  ["ungroup", "ungroup"],
  ["move-workspace", "folder"],
  ["turn-into-project", "folder-plus"],
  ["popout", "square-arrow-out-up-right"],
  ["hand-off", "monitor-up"],
  ["continue-elsewhere", "monitor-up"],
  ["share-guest", "user-plus"],
  ["copy-thread", "message-square"],
  ["copy-thread-id", "hash"],
  ["copy-branch", "git-branch"],
  ["archive", "archive"],
  ["keep-open", "pin"],
  ["snooze:custom", "calendar-clock"],
  ["snooze:indefinite", "infinity"],
  // Files, links and media
  ["open", "code"],
  ["open-with", "app-window"],
  ["open-preview", "eye"],
  ["open-in-diff", "git-compare"],
  ["preview-media", "image"],
  ["open-file", "eye"],
  ["open-in-browser", "globe"],
  ["open-in-preview", "globe"],
  ["open-external", "external-link"],
  ["reveal", "folder-tree"],
  ["download", "download"],
  ["save", "download"],
  ["copy", "copy"],
  ["copy-full", "copy"],
  ["copy-relative", "copy"],
  ["copy-full-path", "copy"],
  ["copy-relative-path", "copy"],
  ["copy-link", "link"],
  ["copy-url", "link"],
  ["copy-image", "image"],
  ["copy-mention", "at-sign"],
  ["add-to-chat", "message-square-plus"],
  ["link-to-thread", "link"],
  ["unlink-from-thread", "unlink"],
  // Terminal
  ["paste", "clipboard-paste"],
  ["select-all", "text-select"],
  ["scroll-to-bottom", "arrow-down-to-line"],
  // Panel tabs and side threads
  ["open-in-main-view", "app-window"],
  ["main", "app-window"],
  ["panel", "panel-right"],
  ["rename", "pencil"],
  ["duplicate", "copy"],
  ["toggle-mute", "volume-x"],
  ["close", "x"],
  ["close-selected", "x"],
  ["close-others", "list-x"],
  ["close-to-right", "arrow-right-to-line"],
  ["close-all", "circle-x"],
  // Archived threads and the status bar
  ["unarchive", "archive-restore"],
  ["hide-bar", "eye-off"],
]);

// Items whose id carries a value: snooze presets and the groups a thread can join.
const MENU_ITEM_ICON_PREFIXES: ReadonlyArray<readonly [string, string]> = [
  ["snooze:after:", "timer"],
  ["snooze:at:", "calendar"],
  ["group:", "list-tree"],
];

export function forkMenuIcon(id: string): string | undefined {
  return (
    MENU_ITEM_ICONS.get(id) ??
    MENU_ITEM_ICON_PREFIXES.find(([prefix]) => id.startsWith(prefix))?.[1]
  );
}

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
    (item) => !takesIcon(item) || hasIcon(item) || forkMenuIcon(item.id) !== undefined,
  );
  return items.map((item) => {
    const children = item.children ? withForkMenuIcons(item.children, true) : undefined;
    const icon = fill && takesIcon(item) && !hasIcon(item) ? forkMenuIcon(item.id) : undefined;
    return {
      ...item,
      ...(children ? { children } : {}),
      ...(icon ? { icon } : {}),
    };
  });
}
