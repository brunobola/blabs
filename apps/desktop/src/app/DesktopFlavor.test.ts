// oxlint-disable effecttsgo/node-builtin-import -- prepareDesktopFlavor runs before Effect and writes with node:fs.
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import * as NodePlatformPath from "@effect/platform-node/NodePath";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, describe, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import * as DesktopConfig from "./DesktopConfig.ts";
import * as DesktopEnvironment from "./DesktopEnvironment.ts";
import { BLABS_FLAVOR, prepareDesktopFlavor, resolveDesktopFlavor } from "./DesktopFlavor.ts";
import { resolveUserDataPath } from "./DesktopUserData.ts";

const withTempHome = <A>(run: (home: string) => A): A => {
  const home = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "t3-flavor-"));
  try {
    return run(home);
  } finally {
    NodeFS.rmSync(home, { recursive: true, force: true });
  }
};

const fakeApp = (input: { readonly isPackaged: boolean; readonly appPath?: string }) => {
  const registered: string[] = [];
  const app = {
    isPackaged: input.isPackaged,
    getAppPath: () => input.appPath ?? "/nowhere",
    setAsDefaultProtocolClient: (protocol: string) => {
      registered.push(protocol);
      return true;
    },
  };
  return { app, registered };
};

const makeEnvironment = (env: Record<string, string | undefined>) =>
  DesktopEnvironment.DesktopEnvironment.pipe(
    Effect.provide(
      DesktopEnvironment.layer({
        dirname: "/repo/apps/desktop/dist-electron",
        homeDirectory: "/Users/alice",
        platform: "win32",
        processArch: "x64",
        appVersion: "0.1.13",
        appPath: "/install/resources/app.asar",
        isPackaged: true,
        resourcesPath: "/install/resources",
        runningUnderArm64Translation: false,
      }).pipe(
        Layer.provide(
          Layer.mergeAll(
            NodeServices.layer,
            NodePlatformPath.layerPosix,
            DesktopConfig.layerTest(env),
          ),
        ),
      ),
    ),
  );

describe("DesktopFlavor", () => {
  it("recognizes only the blabs flavor", () => {
    assert.strictEqual(resolveDesktopFlavor(undefined), undefined);
    assert.strictEqual(resolveDesktopFlavor("nightly"), undefined);
    assert.strictEqual(resolveDesktopFlavor(" Blabs "), BLABS_FLAVOR);
  });

  it("leaves the official build untouched", () =>
    withTempHome((home) => {
      const { app, registered } = fakeApp({ isPackaged: false });
      const env: NodeJS.ProcessEnv = {};
      assert.strictEqual(prepareDesktopFlavor({ app, env, homeDirectory: home }), undefined);
      assert.deepStrictEqual(env, {});
      app.setAsDefaultProtocolClient("t3code");
      assert.deepStrictEqual(registered, ["t3code"]);
      assert.deepStrictEqual(NodeFS.readdirSync(home), []);
    }));

  it("gives a packaged Blabs build its own home and keeps t3code:// links with the official app", () =>
    withTempHome((home) => {
      const appPath = NodePath.join(home, "app");
      NodeFS.mkdirSync(appPath);
      NodeFS.writeFileSync(
        NodePath.join(appPath, "package.json"),
        JSON.stringify({ name: "blabs", t3codeFlavor: "blabs" }),
      );
      const { app, registered } = fakeApp({ isPackaged: true, appPath });
      const env: NodeJS.ProcessEnv = {};

      assert.strictEqual(prepareDesktopFlavor({ app, env, homeDirectory: home }), BLABS_FLAVOR);

      const labsHome = NodePath.join(home, ".blabs");
      assert.strictEqual(env.T3CODE_HOME, labsHome);
      assert.strictEqual(env.T3CODE_DESKTOP_FLAVOR, "blabs");
      assert.strictEqual(env.T3CODE_DESKTOP_APP_USER_MODEL_ID, BLABS_FLAVOR.appUserModelId);
      assert.isFalse(app.setAsDefaultProtocolClient("t3code"));
      assert.deepStrictEqual(registered, []);
      const stateDir = NodePath.join(labsHome, "userdata");
      assert.deepStrictEqual(
        JSON.parse(NodeFS.readFileSync(NodePath.join(stateDir, "desktop-settings.json"), "utf8")),
        { localEnvironmentEnabled: false },
      );
      assert.isTrue(NodeFS.existsSync(NodePath.join(stateDir, "cli-command-first-launch")));
      assert.isFalse(NodeFS.existsSync(NodePath.join(home, ".t3")));
    }));

  it("keeps an explicit T3CODE_HOME and the user's later settings", () =>
    withTempHome((home) => {
      const custom = NodePath.join(home, "custom");
      const settingsPath = NodePath.join(custom, "userdata", "desktop-settings.json");
      NodeFS.mkdirSync(NodePath.dirname(settingsPath), { recursive: true });
      NodeFS.writeFileSync(settingsPath, '{"localEnvironmentEnabled":true}');
      const { app } = fakeApp({ isPackaged: false });
      const env: NodeJS.ProcessEnv = { T3CODE_DESKTOP_FLAVOR: "blabs", T3CODE_HOME: custom };

      prepareDesktopFlavor({ app, env, homeDirectory: home });

      assert.strictEqual(env.T3CODE_HOME, custom);
      assert.strictEqual(
        NodeFS.readFileSync(settingsPath, "utf8"),
        '{"localEnvironmentEnabled":true}',
      );
    }));

  it.effect("names the Blabs window and Electron profile apart from the official app", () =>
    Effect.gen(function* () {
      const official = yield* makeEnvironment({});
      const labs = yield* makeEnvironment({ T3CODE_DESKTOP_FLAVOR: "blabs" });

      assert.strictEqual(official.displayName, "T3 Code (Beta)");
      assert.isTrue(Option.isNone(official.userDataDirectoryName));
      assert.strictEqual(official.appUserModelId, "com.t3tools.t3code");
      assert.strictEqual(labs.displayName, "Blabs");
      assert.deepStrictEqual(labs.userDataDirectoryName, Option.some("blabs"));
      assert.strictEqual(official.releasesUrl, "https://github.com/pingdotgg/t3code/releases");
      assert.strictEqual(labs.releasesUrl, "https://github.com/brunobola/blabs/releases");
    }),
  );

  it.effect("starts the Blabs profile empty instead of adopting the official app's keys", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const directory = yield* fs.makeTempDirectoryScoped({ prefix: "blabs-profile-" });
      yield* fs.makeDirectory(path.join(directory, "t3code"), { recursive: true });
      yield* fs.writeFileString(path.join(directory, "t3code", "Local State"), "official keys");

      const resolved = yield* resolveUserDataPath({
        appDataDirectory: directory,
        isDevelopment: false,
        platform: "win32",
        userDataDirectoryName: Option.some("blabs"),
      });

      assert.strictEqual(resolved, path.join(directory, "blabs"));
      assert.isFalse(yield* fs.exists(path.join(directory, "blabs", "Local State")));
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
