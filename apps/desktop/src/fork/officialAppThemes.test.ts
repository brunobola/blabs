import { describe, expect, it } from "vite-plus/test";

import {
  listInstalledThemeIds,
  trashInstalledTheme,
  type ThemeFolder,
} from "./officialAppThemes.ts";

const folderWith = (files: ReadonlyArray<string>, failOn?: string) => {
  const present = new Set(files.map((file) => `themes/${file}`));
  const trashed: string[] = [];
  const folder: ThemeFolder = {
    directory: "themes",
    join: (...parts) => parts.join("/"),
    readDirectory: async () => files,
    exists: async (file) => present.has(file),
    trash: async (file) => {
      if (file === failOn) throw new Error("locked");
      present.delete(file);
      trashed.push(file);
    },
  };
  return { folder, trashed };
};

describe("installed official themes", () => {
  it("lists theme ids from json files and skips anything that is not a theme id", async () => {
    const { folder } = folderWith([
      "bolalabs.json",
      "ocean.png",
      ".t3-theme-publish.lock",
      "Bad Name.json",
      "system.json",
      "night-owl.json",
    ]);
    expect(await listInstalledThemeIds(folder)).toEqual(["bolalabs", "night-owl"]);
  });

  it("lists nothing when the folder cannot be read", async () => {
    const folder: ThemeFolder = {
      ...folderWith([]).folder,
      readDirectory: () => Promise.reject(new Error("ENOENT")),
    };
    expect(await listInstalledThemeIds(folder)).toEqual([]);
  });

  it("trashes the theme file and its backgrounds, never another theme's", async () => {
    const { folder, trashed } = folderWith(["ocean.json", "ocean.png", "oceanic.json"]);
    expect(await trashInstalledTheme(folder, "ocean")).toEqual({ state: "trashed" });
    expect(trashed).toEqual(["themes/ocean.json", "themes/ocean.png"]);
  });

  it("refuses ids that could leave the themes folder", async () => {
    const { folder, trashed } = folderWith(["ocean.json"]);
    expect(await trashInstalledTheme(folder, "../ocean")).toEqual({ state: "not-found" });
    expect(await trashInstalledTheme(folder, "missing")).toEqual({ state: "not-found" });
    expect(trashed).toEqual([]);
  });

  it("reports a failure only when the theme file itself stays", async () => {
    expect(await trashInstalledTheme(folderWith(["a.json"], "themes/a.json").folder, "a")).toEqual({
      state: "failed",
    });
    expect(
      await trashInstalledTheme(folderWith(["a.json", "a.webp"], "themes/a.webp").folder, "a"),
    ).toEqual({ state: "trashed" });
  });
});
