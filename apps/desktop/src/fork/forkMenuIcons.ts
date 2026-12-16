import * as Electron from "electron";

import { resolveDesktopFlavor } from "../app/DesktopFlavor.ts";
import { NATIVE_MENU_ICON_IMAGES } from "./nativeMenuIconImages.generated.ts";
import { withNativeMenuIcons } from "./nativeMenuIcons.ts";

// Fork-only. Icons for the menus main builds (text editing and the Alt menu), in Blabs on Windows.
// Both stay native whatever the menu style, so they always get icons. macOS menus use template
// images, and Linux is untested; there, and in the official build, upstream's menus stay.
const iconsEnabled = (platform: NodeJS.Platform) =>
  platform === "win32" &&
  // prepareDesktopFlavor sets the variable before the app starts.
  resolveDesktopFlavor(process.env.T3CODE_DESKTOP_FLAVOR) !== undefined;

let watchingTheme = false;
let rebuildApplicationMenu: (() => void) | undefined;

export function makeForkMenuIcons(
  platform: NodeJS.Platform,
  toImage: (dataUrl: string) => Electron.NativeImage | undefined,
) {
  const enabled = iconsEnabled(platform);
  const decorate = (template: readonly Electron.MenuItemConstructorOptions[]) =>
    enabled
      ? withNativeMenuIcons(template, {
          dark: Electron.nativeTheme.shouldUseDarkColors,
          images: NATIVE_MENU_ICON_IMAGES,
          toImage,
        })
      : [...template];

  // Popups are decorated as they open. The application menu is built once, so it is rebuilt
  // when the theme turns light or dark.
  const trackApplicationMenu = (rebuild: () => void) => {
    rebuildApplicationMenu = rebuild;
    if (!enabled || watchingTheme) return;
    watchingTheme = true;
    let dark = Electron.nativeTheme.shouldUseDarkColors;
    Electron.nativeTheme.on("updated", () => {
      if (dark === Electron.nativeTheme.shouldUseDarkColors) return;
      dark = Electron.nativeTheme.shouldUseDarkColors;
      try {
        rebuildApplicationMenu?.();
      } catch {
        // The menu built once already; keeping its old icons beats crashing main.
      }
    });
  };

  return { decorate, trackApplicationMenu };
}
