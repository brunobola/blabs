// Fork-only: a flavored build ships its own icons, because TRADEMARK.md keeps the T3 marks out of
// forks. fork/brand/generate-icons.mjs renders these files from assets/fork/blabs-icon.svg.
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import type { DesktopBuildFlavor } from "./desktop-flavor.ts";

export const BLABS_ICON_ASSETS = {
  macIconPng: "assets/fork/blabs-macos-1024.png",
  linuxIconPng: "assets/fork/blabs-universal-1024.png",
  windowsIconIco: "assets/fork/blabs-windows.ico",
} as const;

// Same target names as resolveWebIconOverrides in brand-assets.ts.
export const BLABS_WEB_ICONS = {
  "favicon.ico": "assets/fork/blabs-web-favicon.ico",
  "favicon-16x16.png": "assets/fork/blabs-web-favicon-16x16.png",
  "favicon-32x32.png": "assets/fork/blabs-web-favicon-32x32.png",
  "apple-touch-icon.png": "assets/fork/blabs-web-apple-touch-180.png",
  "icon-192x192.png": "assets/fork/blabs-web-icon-192x192.png",
  "icon-512x512.png": "assets/fork/blabs-web-icon-512x512.png",
} as const;

const decodeManifest = Schema.decodeEffect(
  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)),
);
const encodeManifest = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

export function resolveFlavorIconAssets(flavor: DesktopBuildFlavor | undefined) {
  return flavor === undefined ? undefined : BLABS_ICON_ASSETS;
}

/** Replaces the official web icons and the PWA name in a built client directory. */
export const applyFlavorWebBrandAssets = Effect.fn("applyFlavorWebBrandAssets")(function* (
  flavor: DesktopBuildFlavor | undefined,
  targetDirectory: string,
) {
  if (flavor === undefined) return;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const repoRoot = yield* path.fromFileUrl(new URL("../..", import.meta.url));
  const target = path.resolve(repoRoot, targetDirectory);

  yield* Effect.forEach(
    Object.entries(BLABS_WEB_ICONS),
    ([fileName, source]) => fs.copyFile(path.join(repoRoot, source), path.join(target, fileName)),
    { concurrency: "unbounded" },
  );

  const manifestPath = path.join(target, "manifest.webmanifest");
  const manifest = yield* decodeManifest(yield* fs.readFileString(manifestPath));
  yield* fs.writeFileString(
    manifestPath,
    yield* encodeManifest({
      ...manifest,
      name: flavor.productName,
      short_name: flavor.productName,
    }),
  );
});
