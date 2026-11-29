import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { createBuildConfig } from "./build-desktop-artifact.ts";
import { BLABS_BUILD_FLAVOR } from "./lib/desktop-flavor.ts";
import {
  applyFlavorWebBrandAssets,
  BLABS_ICON_ASSETS,
  BLABS_WEB_ICONS,
  resolveFlavorIconAssets,
} from "./lib/fork-brand-assets.ts";

const windowsConfig = (env: Record<string, string>) =>
  createBuildConfig("win", "nsis", "0.1.13", false, false, undefined, undefined).pipe(
    Effect.provide(ConfigProvider.layer(ConfigProvider.fromEnv({ env }))),
  );

it.layer(NodeServices.layer)("build-desktop-artifact flavor", (it) => {
  it.effect("keeps the official identity and feed when no flavor is set", () =>
    Effect.gen(function* () {
      const official = yield* windowsConfig({ GITHUB_REPOSITORY: "pingdotgg/t3code" });

      assert.strictEqual(official.appId, "com.t3tools.t3code");
      assert.strictEqual(official.productName, "T3 Code (Beta)");
      assert.strictEqual(official.artifactName, "T3-Code-${version}-${arch}.${ext}");
      assert.isArray(official.publish);
    }),
  );

  it.effect("installs Blabs under its own identity with no update feed", () =>
    Effect.gen(function* () {
      const labs = yield* windowsConfig({
        GITHUB_REPOSITORY: "pingdotgg/t3code",
        T3CODE_DESKTOP_FLAVOR: "blabs",
      });

      assert.strictEqual(labs.appId, "com.bolalabs.blabs");
      assert.strictEqual(labs.productName, "Blabs");
      assert.strictEqual(labs.artifactName, "Blabs-${version}-${arch}.${ext}");
      assert.isNull(labs.publish);
    }),
  );

  it.effect("ignores the official update repository variables", () =>
    Effect.gen(function* () {
      const labs = yield* windowsConfig({
        GITHUB_REPOSITORY: "pingdotgg/t3code",
        T3CODE_DESKTOP_UPDATE_REPOSITORY: "pingdotgg/t3code",
        T3CODE_DESKTOP_FLAVOR: "blabs",
        BLABS_UPDATE_REPOSITORY: " ",
      });

      assert.isNull(labs.publish);
    }),
  );

  it.effect("updates from its own GitHub releases when a repository is set", () =>
    Effect.gen(function* () {
      const labs = yield* windowsConfig({
        GITHUB_REPOSITORY: "pingdotgg/t3code",
        T3CODE_DESKTOP_UPDATE_REPOSITORY: "pingdotgg/t3code",
        T3CODE_DESKTOP_FLAVOR: "blabs",
        BLABS_UPDATE_REPOSITORY: "bolalabs/blabs",
        BLABS_ALLOW_UNSIGNED_UPDATES: "true",
      });

      assert.deepStrictEqual(labs.publish, [
        {
          provider: "github",
          owner: "bolalabs",
          repo: "blabs",
          releaseType: "release",
          channel: "latest",
        },
      ]);
      // Unsigned: no publisher name, so electron-updater checks the installer's sha512 only.
      assert.notProperty(labs.win, "signtoolOptions");
      assert.notProperty(labs.win, "azureSignOptions");
    }),
  );

  it.effect("refuses an unsigned update feed unless it is accepted on purpose", () =>
    Effect.gen(function* () {
      const error = yield* windowsConfig({
        T3CODE_DESKTOP_FLAVOR: "blabs",
        BLABS_UPDATE_REPOSITORY: "bolalabs/blabs",
      }).pipe(Effect.flip);

      assert.strictEqual(error._tag, "UnsignedFlavorUpdatesError");
    }),
  );

  it.effect("rejects an update repository that is not owner/repo", () =>
    Effect.gen(function* () {
      const error = yield* windowsConfig({
        T3CODE_DESKTOP_FLAVOR: "blabs",
        BLABS_UPDATE_REPOSITORY: "https://github.com/bolalabs/blabs",
      }).pipe(Effect.flip);

      assert.strictEqual(error._tag, "InvalidFlavorUpdateRepositoryError");
    }),
  );

  it.effect("never lets the official build read the Blabs repository", () =>
    Effect.gen(function* () {
      const official = yield* windowsConfig({ BLABS_UPDATE_REPOSITORY: "bolalabs/blabs" });

      assert.isNull(official.publish);
    }),
  );

  it.effect("matches the runtime flavor the app reads", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const runtime = yield* fs.readFileString(
        path.join(import.meta.dirname, "../apps/desktop/src/app/DesktopFlavor.ts"),
      );

      assert.include(runtime, `baseName: "${BLABS_BUILD_FLAVOR.productName}"`);
      assert.include(runtime, `appUserModelId: "${BLABS_BUILD_FLAVOR.appId}"`);
      assert.include(runtime, `id: "${BLABS_BUILD_FLAVOR.id}"`);

      const web = yield* fs.readFileString(
        path.join(import.meta.dirname, "../apps/web/src/fork/blabs.ts"),
      );
      assert.include(web, `BLABS_APP_NAME = "${BLABS_BUILD_FLAVOR.productName}"`);
    }),
  );

  it.effect("replaces the official icons and PWA name only in a Blabs build", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const repoRoot = path.join(import.meta.dirname, "..");
      for (const source of [
        ...Object.values(BLABS_ICON_ASSETS),
        ...Object.values(BLABS_WEB_ICONS),
      ]) {
        assert.isTrue(yield* fs.exists(path.join(repoRoot, source)), source);
      }
      assert.isUndefined(resolveFlavorIconAssets(undefined));
      assert.strictEqual(resolveFlavorIconAssets(BLABS_BUILD_FLAVOR), BLABS_ICON_ASSETS);

      const client = yield* fs.makeTempDirectoryScoped({ prefix: "blabs-web-brand-" });
      const officialManifest = yield* fs.readFileString(
        path.join(repoRoot, "apps/web/public/manifest.webmanifest"),
      );
      yield* fs.writeFileString(path.join(client, "manifest.webmanifest"), officialManifest);

      yield* applyFlavorWebBrandAssets(undefined, client);
      assert.deepStrictEqual(yield* fs.readDirectory(client), ["manifest.webmanifest"]);

      yield* applyFlavorWebBrandAssets(BLABS_BUILD_FLAVOR, client);
      const manifest = JSON.parse(
        yield* fs.readFileString(path.join(client, "manifest.webmanifest")),
      );
      assert.strictEqual(manifest.name, "Blabs");
      assert.strictEqual(manifest.short_name, "Blabs");
      assert.deepStrictEqual(manifest.icons, JSON.parse(officialManifest).icons);
      for (const [fileName, source] of Object.entries(BLABS_WEB_ICONS)) {
        const copied = yield* fs.readFile(path.join(client, fileName));
        const expected = yield* fs.readFile(path.join(repoRoot, source));
        assert.isTrue(Buffer.from(copied).equals(Buffer.from(expected)), fileName);
      }
    }).pipe(Effect.scoped),
  );
});
