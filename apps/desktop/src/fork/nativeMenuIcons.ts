import type * as Electron from "electron";

// Fork-only. Icons for the menus the main process builds itself (the text editing menu and the
// application menu that Alt opens on Windows). The renderer's native menus get theirs from
// apps/web/src/localApi.ts, in the same colors. Main has no canvas, so
// fork/brand/generate-menu-icons.mjs renders these names into nativeMenuIconImages.generated.ts.

// Disabled items keep a full-strength icon on Windows, so they get a dimmed color instead.
export const NATIVE_MENU_ICON_COLORS = {
  dark: "#c8c8c8",
  light: "#555555",
  darkDisabled: "#808080",
  lightDisabled: "#a6a6a6",
} as const;
export type NativeMenuIconVariant = keyof typeof NATIVE_MENU_ICON_COLORS;
export type NativeMenuIconImages = Readonly<
  Record<string, Readonly<Record<NativeMenuIconVariant, string>>>
>;

// Keyed by role, else by id: labels are translated.
export const NATIVE_MENU_ICONS: Readonly<Record<string, string>> = {
  undo: "undo-2",
  redo: "redo-2",
  cut: "scissors",
  copy: "copy",
  paste: "clipboard-paste",
  "paste-as-text": "clipboard-type",
  delete: "delete",
  selectAll: "text-select",
  reload: "rotate-cw",
  "force-reload": "refresh-cw",
  "toggle-devtools": "code",
  "use-custom-frontend": "app-window",
  "restore-frontend": "rotate-ccw",
  "zoom-reset": "search",
  "zoom-in": "zoom-in",
  "zoom-out": "zoom-out",
  togglefullscreen: "maximize",
  minimize: "minus",
  close: "x",
  quit: "log-out",
  settings: "settings",
  "check-for-updates": "circle-arrow-down",
  "copy-link": "link",
  "copy-email": "mail",
  "copy-image": "image",
  "add-to-dictionary": "book-plus",
};

/**
 * Adds icons to the items it knows. Windows menus keep an icon column either way, so unknown
 * items (spelling suggestions, submenu titles) stay aligned without one.
 */
export function withNativeMenuIcons(
  template: readonly Electron.MenuItemConstructorOptions[],
  options: {
    readonly dark: boolean;
    readonly images: NativeMenuIconImages;
    readonly toImage: (dataUrl: string) => Electron.NativeImage | undefined;
  },
): Electron.MenuItemConstructorOptions[] {
  return template.map((item) => {
    if (Array.isArray(item.submenu)) {
      return { ...item, submenu: withNativeMenuIcons(item.submenu, options) };
    }
    if (item.icon !== undefined || item.type === "checkbox" || item.type === "radio") return item;
    const name = NATIVE_MENU_ICONS[item.role ?? item.id ?? ""];
    const images = name === undefined ? undefined : options.images[name];
    if (images === undefined) return item;
    const variant: NativeMenuIconVariant = `${options.dark ? "dark" : "light"}${
      item.enabled === false ? "Disabled" : ""
    }`;
    const icon = options.toImage(images[variant]);
    return icon === undefined ? item : { ...item, icon };
  });
}
