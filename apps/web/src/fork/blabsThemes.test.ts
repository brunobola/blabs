import { THEME_CSS_MAX_LENGTH } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";

import { getThemeDefinition, getThemeModes, parseThemeFile } from "../themePalette";
import { BLABS_APP_NAME } from "./blabs";
import { BOLALABS_THEME_FILES, BOLALABS_THEME_ID } from "./blabsThemes";

describe("BolaLabs themes", () => {
  it("parse as dark themes with a light variant in the BolaLabs collection", () => {
    const themes = BOLALABS_THEME_FILES.map((file) => parseThemeFile(file));
    expect(themes.map((theme) => [theme.id, theme.label])).toEqual([
      [BOLALABS_THEME_ID, "BolaLabs"],
      ["bolalabs-palette", "BolaLabs Palette"],
    ]);
    for (const theme of themes) {
      expect(theme.appearance).toBe("dark");
      expect(getThemeModes(theme)).toEqual(["light", "dark"]);
      expect(theme.collection).toEqual({ id: "bolalabs", label: "BolaLabs" });
      expect(theme.css!.length).toBeLessThanOrEqual(THEME_CSS_MAX_LENGTH);
    }
  });

  it("keep T3 Code's name out of the header and the theme's drawn menu icons off real ones", () => {
    const css = parseThemeFile(BOLALABS_THEME_FILES[0]).css!;
    expect(css).not.toContain("T3 Code");
    expect(css).toContain(
      '[data-slot=sidebar] a[href]:first-child{gap:7px;align-items:center;&::after{content:""',
    );
    // The theme masks icons onto menu rows only while no row starts with a real icon.
    const menuRules = css.split('[data-context-menu][data-level="0"]').length - 1;
    const guarded =
      css.split(
        '[data-context-menu][data-level="0"]:not(:has(button[role=menuitem]>svg:first-child))',
      ).length - 1;
    expect(menuRules).toBeGreaterThan(0);
    expect(guarded).toBe(menuRules);
  });

  it("are built-ins only inside Blabs", async () => {
    expect(getThemeDefinition(BOLALABS_THEME_ID)).toBeNull();

    vi.resetModules();
    vi.doMock("./blabs", () => ({ BLABS_APP_NAME, isBlabsDesktop: true }));
    try {
      const blabsPalette = await import("../themePalette");
      expect(blabsPalette.getThemeDefinition(BOLALABS_THEME_ID)?.label).toBe("BolaLabs");
      expect(blabsPalette.isKnownThemePreference("bolalabs-palette")).toBe(true);
      expect(blabsPalette.BLABS_BUILT_IN_THEMES.map((theme) => theme.id)).toEqual([
        "bolalabs",
        "bolalabs-palette",
      ]);
    } finally {
      vi.doUnmock("./blabs");
      vi.resetModules();
    }
  });
});
