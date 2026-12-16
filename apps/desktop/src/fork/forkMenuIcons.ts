import * as Electron from "electron";

import { resolveDesktopFlavor } from "../app/DesktopFlavor.ts";
import { NATIVE_MENU_ICON_IMAGES } from "./nativeMenuIconImages.generated.ts";
import { withNativeMenuIcons } from "./nativeMenuIcons.ts";

// Fork-only. Icons for the menus main builds, in Blabs on Windows with the Native menu style;
// other systems and the official build keep upstream's menus. macOS menus use template images,
// and Linux is untested. The renderer's own native menus follow the same setting in localApi.ts.
let nativeStyle = true;
let applicationMenu:
  | { readonly platform: NodeJS.Platform; readonly icons: boolean; readonly rebuild: () => void }
  | undefined;
let watchingTheme = false;

const iconsEnabled = (platform: NodeJS.Platform) =>
  platform === "win32" &&
  nativeStyle &&
  // prepareDesktopFlavor sets the variable before the app starts.
  resolveDesktopFlavor(process.env.T3CODE_DESKTOP_FLAVOR) !== undefined;

const rebuildApplicationMenu = () => {
  try {
    applicationMenu?.rebuild();
  } catch {
    // The menu built once already; keeping its old icons beats crashing main.
  }
};

/** Called with the saved client settings at startup and whenever the renderer saves them. */
export function setForkMenuStyle(themedContextMenus: boolean) {
  if (nativeStyle === !themedContextMenus) return;
  nativeStyle = !themedContextMenus;
  if (applicationMenu && applicationMenu.icons !== iconsEnabled(applicationMenu.platform)) {
    rebuildApplicationMenu();
  }
}

export function makeForkMenuIcons(
  platform: NodeJS.Platform,
  toImage: (dataUrl: string) => Electron.NativeImage | undefined,
) {
  const decorate = (template: readonly Electron.MenuItemConstructorOptions[]) =>
    iconsEnabled(platform)
      ? withNativeMenuIcons(template, {
          dark: Electron.nativeTheme.shouldUseDarkColors,
          images: NATIVE_MENU_ICON_IMAGES,
          toImage,
        })
      : [...template];

  // Popups are decorated as they open. The application menu is built once, so it is rebuilt
  // when the theme turns light or dark, and when the menu style changes.
  const trackApplicationMenu = (rebuild: () => void) => {
    applicationMenu = { platform, icons: iconsEnabled(platform), rebuild };
    if (watchingTheme || platform !== "win32") return;
    watchingTheme = true;
    let dark = Electron.nativeTheme.shouldUseDarkColors;
    Electron.nativeTheme.on("updated", () => {
      if (dark === Electron.nativeTheme.shouldUseDarkColors) return;
      dark = Electron.nativeTheme.shouldUseDarkColors;
      if (applicationMenu?.icons) rebuildApplicationMenu();
    });
  };

  return { decorate, trackApplicationMenu };
}
