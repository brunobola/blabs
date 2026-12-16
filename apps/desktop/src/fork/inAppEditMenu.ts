import type { ContextMenuItem } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Electron from "electron";

import { makeIpcMethod } from "../ipc/DesktopIpc.ts";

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
function toInAppMenuItems(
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

/**
 * Opening the in-app menu blurs the field, and Chromium drops a field's spelling marks on blur, so
 * replaceMisspelling has nothing left to replace. The right-click selected the word, and focus
 * comes back with that selection, so a suggestion replaces the selection instead.
 */
export const SPELLING_SUGGESTION_ID = "spelling-suggestion";

interface PendingMenu {
  readonly requestId: number;
  readonly contents: Electron.WebContents;
  readonly window: Electron.BrowserWindow;
  readonly template: readonly Electron.MenuItemConstructorOptions[];
}

// Keyed by webContents id, which is all an IPC event carries.
const enabledContents = new Set<number>();
const pendingMenus = new Map<number, PendingMenu>();
let nextRequestId = 0;

export const setEnabled = makeIpcMethod({
  channel: EDIT_MENU_ENABLED_CHANNEL,
  payload: Schema.Boolean,
  result: Schema.Void,
  handler: (enabled, event) =>
    Effect.sync(() => {
      if (!event) return;
      if (enabled) enabledContents.add(event.sender.id);
      else enabledContents.delete(event.sender.id);
    }),
});

export const choose = makeIpcMethod({
  channel: EDIT_MENU_CHOOSE_CHANNEL,
  payload: Schema.Struct({ requestId: Schema.Number, itemId: Schema.NullOr(Schema.String) }),
  result: Schema.Void,
  handler: ({ requestId, itemId }, event) =>
    Effect.sync(() => {
      const pending = event ? pendingMenus.get(event.sender.id) : undefined;
      if (!pending || pending.requestId !== requestId) return;
      pendingMenus.delete(pending.contents.id);
      const { contents, window, template } = pending;
      if (itemId === null || contents.isDestroyed() || window.isDestroyed()) return;
      const entry = template[Number(itemId)];
      if (!entry || entry.type === "separator" || entry.enabled === false) return;
      if (entry.id === SPELLING_SUGGESTION_ID && entry.label) {
        contents.replace(entry.label);
        return;
      }
      // A MenuItem runs a role on the given contents and calls `click` otherwise, as a native menu would.
      new Electron.MenuItem(entry).click(undefined, window, contents);
    }),
});

/** Hands the menu to the renderer when it asked for in-app menus; false means draw it natively. */
export function showInAppEditMenu(
  contents: Electron.WebContents,
  window: Electron.BrowserWindow,
  template: readonly Electron.MenuItemConstructorOptions[],
  sourceType: string,
): boolean {
  if (!enabledContents.has(contents.id)) return false;
  if (!pendingMenus.has(contents.id)) {
    contents.once("destroyed", () => {
      enabledContents.delete(contents.id);
      pendingMenus.delete(contents.id);
    });
  }
  nextRequestId += 1;
  pendingMenus.set(contents.id, { requestId: nextRequestId, contents, window, template });
  contents.send(EDIT_MENU_SHOW_CHANNEL, {
    requestId: nextRequestId,
    items: toInAppMenuItems(template),
    source: sourceType === "keyboard" ? "keyboard" : "mouse",
  });
  return true;
}
