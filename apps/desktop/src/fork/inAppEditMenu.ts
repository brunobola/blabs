import type { ContextMenuItem } from "@t3tools/contracts";
import * as Electron from "electron";

import { NATIVE_MENU_ICONS } from "./nativeMenuIcons.ts";
import {
  EDIT_MENU_CHOOSE_CHANNEL,
  EDIT_MENU_ENABLED_CHANNEL,
  EDIT_MENU_SHOW_CHANNEL,
} from "./officialAppChannels.ts";

// Fork-only (Blabs). Main builds the text editing menu (spelling, links, Cut, Copy, Paste) from
// the right-click itself. With in-app menus on, the renderer draws it and main runs the choice,
// so spelling suggestions still come from Chromium. Web views and other guests stay native.

/** Template positions become the ids, so a choice maps back to its template item. */
export function toInAppMenuItems(
  template: readonly Electron.MenuItemConstructorOptions[],
): ContextMenuItem[] {
  const items: ContextMenuItem[] = [];
  let separatorBefore = false;
  template.forEach((entry, index) => {
    if (entry.type === "separator") {
      separatorBefore = items.length > 0;
      return;
    }
    const icon = NATIVE_MENU_ICONS[entry.role ?? entry.id ?? ""];
    items.push({
      id: String(index),
      label: entry.label ?? "",
      ...(entry.enabled === false ? { disabled: true } : {}),
      ...(separatorBefore ? { separatorBefore: true } : {}),
      ...(icon ? { icon } : {}),
    });
    separatorBefore = false;
  });
  return items;
}

interface PendingMenu {
  readonly requestId: number;
  readonly window: Electron.BrowserWindow;
  readonly template: readonly Electron.MenuItemConstructorOptions[];
}

const enabledContents = new WeakSet<Electron.WebContents>();
const pendingMenus = new WeakMap<Electron.WebContents, PendingMenu>();
let nextRequestId = 0;
let installed = false;

export function installInAppEditMenu(): void {
  if (installed) return;
  installed = true;
  Electron.ipcMain.on(EDIT_MENU_ENABLED_CHANNEL, (event, enabled: unknown) => {
    if (enabled === true) enabledContents.add(event.sender);
    else enabledContents.delete(event.sender);
  });
  Electron.ipcMain.on(EDIT_MENU_CHOOSE_CHANNEL, (event, requestId: unknown, itemId: unknown) => {
    const contents = event.sender;
    const pending = pendingMenus.get(contents);
    if (!pending || pending.requestId !== requestId) return;
    pendingMenus.delete(contents);
    if (typeof itemId !== "string" || contents.isDestroyed() || pending.window.isDestroyed()) {
      return;
    }
    const entry = pending.template[Number(itemId)];
    if (!entry || entry.type === "separator" || entry.enabled === false) return;
    // A MenuItem runs a role on the given contents and calls `click` otherwise, as a native menu would.
    new Electron.MenuItem(entry).click(undefined, pending.window, contents);
  });
}

/** Hands the menu to the renderer when it asked for in-app menus; false means draw it natively. */
export function showInAppEditMenu(
  contents: Electron.WebContents,
  window: Electron.BrowserWindow,
  template: readonly Electron.MenuItemConstructorOptions[],
  sourceType: string,
): boolean {
  if (!enabledContents.has(contents)) return false;
  nextRequestId += 1;
  pendingMenus.set(contents, { requestId: nextRequestId, window, template });
  contents.send(EDIT_MENU_SHOW_CHANNEL, {
    requestId: nextRequestId,
    items: toInAppMenuItems(template),
    source: sourceType === "keyboard" ? "keyboard" : "mouse",
  });
  return true;
}
