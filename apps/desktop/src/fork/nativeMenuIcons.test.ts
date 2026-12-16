import type * as Electron from "electron";
import { describe, expect, it } from "vite-plus/test";

import { NATIVE_MENU_ICON_IMAGES } from "./nativeMenuIconImages.generated.ts";
import {
  NATIVE_MENU_ICON_COLORS,
  NATIVE_MENU_ICONS,
  withNativeMenuIcons,
} from "./nativeMenuIcons.ts";

// Stands in for nativeImage: the data URL itself shows which variant was picked.
const toImage = (dataUrl: string) => dataUrl as unknown as Electron.NativeImage;
const decorate = (template: Electron.MenuItemConstructorOptions[], dark = true) =>
  withNativeMenuIcons(template, { dark, images: NATIVE_MENU_ICON_IMAGES, toImage });

describe("withNativeMenuIcons", () => {
  it("has a generated image in every variant for each mapped icon", () => {
    for (const name of new Set(Object.values(NATIVE_MENU_ICONS))) {
      expect(Object.keys(NATIVE_MENU_ICON_IMAGES[name] ?? {}).toSorted()).toEqual(
        Object.keys(NATIVE_MENU_ICON_COLORS).toSorted(),
      );
    }
  });

  it("picks icons by role, then id, dimmed when disabled, and in the theme's color", () => {
    const [cut, copy, reload, word, check] = decorate(
      [
        { role: "cut", label: "Cut" },
        { role: "copy", label: "Copy", enabled: false },
        { id: "reload", label: "Reload" },
        { label: "suggestion" },
        { id: "reload", label: "Checked", type: "checkbox", checked: true },
      ],
      false,
    );
    expect(cut?.icon).toBe(NATIVE_MENU_ICON_IMAGES.scissors?.light);
    expect(copy?.icon).toBe(NATIVE_MENU_ICON_IMAGES.copy?.lightDisabled);
    expect(reload?.icon).toBe(NATIVE_MENU_ICON_IMAGES["rotate-cw"]?.light);
    expect(word?.icon).toBeUndefined();
    expect(check?.icon).toBeUndefined();
  });

  it("decorates submenu items but not the submenu title", () => {
    const [edit] = decorate([{ label: "Edit", submenu: [{ role: "paste", label: "Paste" }] }]);
    expect(edit?.icon).toBeUndefined();
    expect(Array.isArray(edit?.submenu) && edit.submenu[0]?.icon).toBe(
      NATIVE_MENU_ICON_IMAGES["clipboard-paste"]?.dark,
    );
  });
});
