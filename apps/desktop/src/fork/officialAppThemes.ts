import type { OfficialAppThemeTrash } from "@t3tools/contracts";

// Fork-only (Blabs). The official server owns ~/.t3/userdata/themes and has no way to delete a
// theme. It watches that folder, so moving a file to the Recycle Bin drops the theme from every
// client, and restoring it brings the theme back.

const THEME_ID = /^(?!(?:system|light|dark)$)[a-z0-9](?:[a-z0-9-]{0,47})$/;
/** Must match THEME_BACKGROUND_EXTENSIONS in apps/server/src/environmentTheme.ts. */
const BACKGROUND_EXTENSIONS = ["webp", "png", "jpg", "jpeg"] as const;

export interface ThemeFolder {
  readonly directory: string;
  readonly join: (...parts: ReadonlyArray<string>) => string;
  readonly readDirectory: (directory: string) => Promise<ReadonlyArray<string>>;
  readonly exists: (file: string) => Promise<boolean>;
  readonly trash: (file: string) => Promise<void>;
}

export const listInstalledThemeIds = async (
  folder: ThemeFolder,
): Promise<ReadonlyArray<string>> => {
  const names = await folder.readDirectory(folder.directory).catch(() => []);
  return names.flatMap((name) => {
    if (!name.endsWith(".json")) return [];
    const id = name.slice(0, -".json".length);
    return THEME_ID.test(id) ? [id] : [];
  });
};

export const trashInstalledTheme = async (
  folder: ThemeFolder,
  themeId: string,
): Promise<OfficialAppThemeTrash> => {
  if (!THEME_ID.test(themeId)) return { state: "not-found" };
  const themeFile = folder.join(folder.directory, `${themeId}.json`);
  if (!(await folder.exists(themeFile))) return { state: "not-found" };
  try {
    await folder.trash(themeFile);
  } catch {
    return { state: "failed" };
  }
  // Once the theme file is gone the theme is gone; a background left behind is only unused.
  for (const extension of BACKGROUND_EXTENSIONS) {
    const background = folder.join(folder.directory, `${themeId}.${extension}`);
    if (await folder.exists(background)) await folder.trash(background).catch(() => undefined);
  }
  return { state: "trashed" };
};
