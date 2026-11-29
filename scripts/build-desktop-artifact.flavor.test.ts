import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { createBuildConfig } from "./build-desktop-artifact.ts";
import { LABS_BUILD_FLAVOR } from "./lib/desktop-flavor.ts";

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

  it.effect("installs the labs flavor under its own identity with no update feed", () =>
    Effect.gen(function* () {
      const labs = yield* windowsConfig({
        GITHUB_REPOSITORY: "pingdotgg/t3code",
        T3CODE_DESKTOP_FLAVOR: "labs",
      });

      assert.strictEqual(labs.appId, "com.t3codelabs.desktop");
      assert.strictEqual(labs.productName, "T3 Code Labs");
      assert.strictEqual(labs.artifactName, "T3-Code-Labs-${version}-${arch}.${ext}");
      assert.isNull(labs.publish);
    }),
  );

  it.effect("matches the runtime flavor the app reads", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const runtime = yield* fs.readFileString(
        path.join(import.meta.dirname, "../apps/desktop/src/app/DesktopFlavor.ts"),
      );

      assert.include(runtime, `baseName: "${LABS_BUILD_FLAVOR.productName}"`);
      assert.include(runtime, `appUserModelId: "${LABS_BUILD_FLAVOR.appId}"`);
      assert.include(runtime, `id: "${LABS_BUILD_FLAVOR.id}"`);
    }),
  );
});
