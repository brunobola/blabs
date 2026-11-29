import { msg } from "gt-react";

// Fork-only. The `themedContextMenus` client setting, shown as a choice between two menu styles.
export const MENU_STYLES = ["native", "in-app"] as const;
export type MenuStyle = (typeof MENU_STYLES)[number];

export const MENU_STYLE_LABELS: Record<MenuStyle, string> = {
  native: msg("Native", { $context: "menu style that uses the system's own menus" }),
  "in-app": msg("In-app", { $context: "menu style drawn inside the app" }),
};

export function menuStyleOf(themedContextMenus: boolean): MenuStyle {
  return themedContextMenus ? "in-app" : "native";
}

export function themedContextMenusFor(style: MenuStyle): boolean {
  return style === "in-app";
}
