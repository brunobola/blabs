import { isBlabsDesktop } from "./blabs";
import bolalabsTheme from "./themes/bolalabs.json";
import bolalabsPaletteTheme from "./themes/bolalabs-palette.json";

// Fork-only. fork/sync-theme.ps1 writes the JSON from the BolaLabs theme project; do not edit it here.
export const BOLALABS_THEME_ID = "bolalabs";

/** Theme files in the published format, so they parse exactly as an installed copy would. */
export const BOLALABS_THEME_FILES: ReadonlyArray<unknown> = [bolalabsTheme, bolalabsPaletteTheme];

/** Blabs ships the BolaLabs themes as built-ins; the official app and the web keep upstream's. */
export const BLABS_BUILT_IN_THEME_FILES: ReadonlyArray<unknown> = isBlabsDesktop
  ? BOLALABS_THEME_FILES
  : [];
