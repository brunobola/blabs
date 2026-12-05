import { msg, type Msg } from "gt-react";

// Fork-only. The `themedContextMenus` client setting, shown as a choice between two menu styles.
export const MENU_STYLES = ["native", "in-app"] as const;
export type MenuStyle = (typeof MENU_STYLES)[number];

export const MENU_STYLE_LABELS: Record<MenuStyle, string | Msg> = {
  native: msg({ context: "menu style that uses the system's own menus" })`Native`,
  "in-app": msg({ context: "menu style drawn inside the app" })`In-app`,
};

export function menuStyleOf(themedContextMenus: boolean): MenuStyle {
  return themedContextMenus ? "in-app" : "native";
}

export function themedContextMenusFor(style: MenuStyle): boolean {
  return style === "in-app";
}
