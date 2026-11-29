import { describe, expect, it } from "vite-plus/test";

import { MENU_STYLES, menuStyleOf, themedContextMenusFor } from "./menuStyle.logic";

describe("menu style", () => {
  it("maps each choice to the themedContextMenus setting and back", () => {
    expect(menuStyleOf(false)).toBe("native");
    expect(menuStyleOf(true)).toBe("in-app");
    for (const style of MENU_STYLES) {
      expect(menuStyleOf(themedContextMenusFor(style))).toBe(style);
    }
  });
});
