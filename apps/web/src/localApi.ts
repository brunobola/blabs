import type {
  ConfirmDialogOptions,
  ContextMenuItem,
  ContextMenuSource,
  LocalApi,
} from "@t3tools/contracts";
import { getMessages, msg } from "gt-react";

import { isWebUrl } from "./browser/webUrl";
import { requestConfirmDialog } from "./confirmDialog";
import {
  dismissContextMenu,
  rasterizeMenuIcon,
  showContextMenuFallback,
} from "./contextMenuFallback";
import { readBrowserClientSettings, writeBrowserClientSettings } from "./clientPersistenceStorage";
import { syncInAppEditMenu } from "./fork/inAppEditMenu";
import { withForkMenuIcons } from "./fork/menuIcons";

let cachedApi: LocalApi | undefined;
let themedContextMenus = false;

export function setThemedContextMenus(enabled: boolean): void {
  themedContextMenus = enabled;
  syncInAppEditMenu(enabled);
}

// Native menus follow the app's light or dark mode, so the icon color follows it too. Windows
// draws a disabled item's icon at full strength, so those get a dimmed color. Main's own menus
// use the same colors (apps/desktop/src/fork/nativeMenuIcons.ts).
// macOS menus need template images to recolor on highlight, so they keep their own icons.
const drawsNativeMenuIcons = () => !/^Mac/.test(navigator.platform);
const nativeMenuIconColor = (disabled: boolean) =>
  document.documentElement.classList.contains("dark")
    ? disabled
      ? "#808080"
      : "#c8c8c8"
    : disabled
      ? "#a6a6a6"
      : "#555555";

function withNativeMenuIcons<T extends string>(
  items: readonly ContextMenuItem<T>[],
): ContextMenuItem<T>[] {
  return items.map((item) => {
    const children = item.children ? withNativeMenuIcons(item.children) : undefined;
    // Windows draws an item's icon in the check column, so checkable items keep only the check.
    const iconImage =
      item.iconImage ??
      (item.icon && typeof item.checked !== "boolean"
        ? rasterizeMenuIcon(item.icon, nativeMenuIconColor(item.disabled === true))
        : null);
    return {
      ...item,
      ...(children ? { children } : {}),
      ...(iconImage ? { iconImage } : {}),
    };
  });
}

export function createLocalApi(): LocalApi {
  return {
    dialogs: {
      pickFolder: async (options) => {
        if (!window.desktopBridge) return null;
        return window.desktopBridge.pickFolder(options);
      },
      confirm: async (message, options?: ConfirmDialogOptions) => {
        return requestConfirmDialog(message, options) ?? false;
      },
    },
    shell: {
      openExternal: async (url) => {
        const m = await getMessages();
        if (window.desktopBridge) {
          const opened = await window.desktopBridge.openExternal(url);
          if (!opened) {
            throw new Error(m(msg("Unable to open link.")));
          }
          return;
        }

        if (!isWebUrl(url)) throw new Error(m(msg("Unable to open link.")));
        // `noopener` makes open() return null even on success, so open a blank tab to detect a
        // blocked pop-up, then navigate it through a `noreferrer` link to keep our origin private.
        const opened = window.open("", "_blank");
        if (!opened) throw new Error(m(msg("Unable to open link.")));
        opened.opener = null;
        const link = opened.document.createElement("a");
        link.href = url;
        link.rel = "noreferrer";
        opened.document.body.append(link);
        link.click();
      },
      openSystemSettings: async (pane) => {
        const m = await getMessages();
        if (!window.desktopBridge) {
          throw new Error(m(msg("Unable to open System Settings.")));
        }
        const opened = await window.desktopBridge.openSystemSettings(pane);
        if (!opened) {
          throw new Error(m(msg("Unable to open System Settings.")));
        }
      },
    },
    contextMenu: {
      show: async <T extends string>(
        items: readonly ContextMenuItem<T>[],
        position?: { x: number; y: number },
        source?: ContextMenuSource,
        options?: { minWidth: number },
      ): Promise<T | null> => {
        const m = await getMessages();
        const menu = withForkMenuIcons(items);
        // macOS always uses the themed menu upstream; the fork setting picks it elsewhere.
        if (
          window.desktopBridge &&
          !themedContextMenus &&
          window.desktopBridge.getClientPlatform() !== "darwin"
        ) {
          const withIcons = drawsNativeMenuIcons() ? withNativeMenuIcons(menu) : menu;
          return window.desktopBridge.showContextMenu(
            withIcons,
            position,
            source,
          ) as Promise<T | null>;
        }
        return showContextMenuFallback(menu, position, source, m, options?.minWidth);
      },
      close: async () => {
        dismissContextMenu();
      },
    },
    persistence: {
      getClientSettings: async () => {
        if (window.desktopBridge) {
          return window.desktopBridge.getClientSettings();
        }
        return readBrowserClientSettings();
      },
      setClientSettings: async (settings) => {
        if (window.desktopBridge) {
          return window.desktopBridge.setClientSettings(settings);
        }
        writeBrowserClientSettings(settings);
      },
    },
  };
}

export function readLocalApi(): LocalApi | undefined {
  if (typeof window === "undefined") return undefined;
  if (cachedApi) return cachedApi;

  cachedApi = createLocalApi();
  return cachedApi;
}

export function ensureLocalApi(): LocalApi {
  const api = readLocalApi();
  if (!api) {
    throw new Error("Local API not found");
  }
  return api;
}
