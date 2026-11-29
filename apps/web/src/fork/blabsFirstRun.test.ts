import { describe, expect, it, vi } from "vite-plus/test";

import { applyBlabsFirstRunDefaults } from "./blabsFirstRun";

function setup(stored: Record<string, string> = {}, selectThemeResult = true) {
  const values = new Map(Object.entries(stored));
  const effects = {
    storage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
    },
    selectTheme: vi.fn((_themeId: string) => selectThemeResult),
    enableInAppMenus: vi.fn(),
  };
  return { values, effects };
}

describe("applyBlabsFirstRunDefaults", () => {
  it("picks BolaLabs and in-app menus on Blabs' first launch only", () => {
    const { effects } = setup();
    applyBlabsFirstRunDefaults(effects, true);
    applyBlabsFirstRunDefaults(effects, true);

    expect(effects.selectTheme.mock.calls).toEqual([["bolalabs"]]);
    expect(effects.enableInAppMenus).toHaveBeenCalledTimes(1);
  });

  it("keeps a theme the user already picked", () => {
    const { effects } = setup({ "t3code:theme": "grove" });
    applyBlabsFirstRunDefaults(effects, true);

    expect(effects.selectTheme).not.toHaveBeenCalled();
    expect(effects.enableInAppMenus).toHaveBeenCalledTimes(1);
  });

  it("does nothing outside Blabs", () => {
    const { values, effects } = setup();
    applyBlabsFirstRunDefaults(effects, false);

    expect(effects.selectTheme).not.toHaveBeenCalled();
    expect(effects.enableInAppMenus).not.toHaveBeenCalled();
    expect(values.size).toBe(0);
  });

  it("tries again next launch when the theme could not be saved", () => {
    const { values, effects } = setup({}, false);
    applyBlabsFirstRunDefaults(effects, true);

    expect(effects.enableInAppMenus).not.toHaveBeenCalled();
    expect(values.size).toBe(0);
  });
});
