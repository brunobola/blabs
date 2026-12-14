// oxlint-disable t3code/no-mock-soup-in-tests -- Fork test written before upstream banned mocks; it stubs the Blabs flavor flag and Electron, which have no in-memory layer.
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

  it("keep T3 Code's name out of the Blabs header and the theme's drawn menu icons off real ones", () => {
    const css = parseThemeFile(BOLALABS_THEME_FILES[0]).css!;
    // The theme writes "T3 Code" only over the stock app's own link; Blabs keeps its wordmark and
    // gets the status dot alone.
    const written = css.split('content:"T3 Code"');
    expect(written).toHaveLength(2);
    const before = written[0]!;
    expect(before).toContain(":not([data-sidebar-brand]){");
    const scope = before.slice(before.lastIndexOf(":not([data-sidebar-brand]){"));
    // Still inside that block: more braces opened than closed since it began.
    expect(scope.split("{").length - scope.split("}").length).toBeGreaterThan(0);
    expect(css).toContain('[data-sidebar-brand]::after{content:""');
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
