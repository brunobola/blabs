import { isBlabsDesktop } from "./blabs";
import bolalabsTheme from "./themes/bolalabs.json";
import bolalabsPaletteTheme from "./themes/bolalabs-palette.json";

// Fork-only. fork/sync-theme.ps1 copies the published BolaLabs theme files; do not edit them here.
export const BOLALABS_THEME_ID = "bolalabs";

/**
 * The published files, so they parse exactly as an installed copy would. Their ids come from their
 * names; the collection groups them in Blabs and is not part of the published files.
 */
export const BOLALABS_THEME_FILES: ReadonlyArray<unknown> = [
  bolalabsTheme,
  bolalabsPaletteTheme,
].map((file) => ({ ...file, collection: { id: "bolalabs", label: "BolaLabs" } }));

/** Blabs ships the BolaLabs themes as built-ins; the official app and the web keep upstream's. */
export const BLABS_BUILT_IN_THEME_FILES: ReadonlyArray<unknown> = isBlabsDesktop
  ? BOLALABS_THEME_FILES
  : [];
