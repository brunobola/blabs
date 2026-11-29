import { updateClientSettings } from "../hooks/useSettings";
import { setTheme } from "../hooks/useTheme";
import { isBlabsDesktop } from "./blabs";
import { BOLALABS_THEME_ID } from "./blabsThemes";

// Fork-only. Blabs has its own browser profile, so these keys never touch the official app.
const FIRST_RUN_MARKER_KEY = "blabs:first-run-defaults:v1";
// hooks/useTheme.ts keeps the selected theme here; absent means the user never picked one.
const THEME_STORAGE_KEY = "t3code:theme";

export interface BlabsFirstRunEffects {
  readonly storage: Pick<Storage, "getItem" | "setItem">;
  readonly selectTheme: (themeId: string) => boolean;
  readonly enableInAppMenus: () => void;
}

/**
 * Blabs opens on the BolaLabs theme with in-app menus. It runs once, so whatever the user picks
 * afterwards sticks; a failed theme write leaves the marker unset to try again next launch.
 */
export function applyBlabsFirstRunDefaults(
  effects: BlabsFirstRunEffects,
  enabled = isBlabsDesktop,
): void {
  if (!enabled) return;
  try {
    if (effects.storage.getItem(FIRST_RUN_MARKER_KEY) !== null) return;
    if (
      effects.storage.getItem(THEME_STORAGE_KEY) === null &&
      !effects.selectTheme(BOLALABS_THEME_ID)
    ) {
      return;
    }
    effects.enableInAppMenus();
    effects.storage.setItem(FIRST_RUN_MARKER_KEY, "1");
  } catch {
    // Blocked storage: keep upstream's defaults rather than fail the launch.
  }
}

export function startBlabsFirstRunDefaults(): void {
  applyBlabsFirstRunDefaults({
    storage: {
      getItem: (key) => window.localStorage.getItem(key),
      setItem: (key, value) => window.localStorage.setItem(key, value),
    },
    selectTheme: setTheme,
    enableInAppMenus: () => void updateClientSettings({ themedContextMenus: true }),
  });
}
