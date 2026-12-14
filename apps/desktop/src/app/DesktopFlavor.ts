// oxlint-disable effecttsgo/node-builtin-import -- Runs before the Effect runtime exists: config reads the env it sets.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

// Fork-only. A flavored build installs beside the official app and uses the official app's
// server as a remote, so it needs its own profile, T3 home, install identity and window name.
// scripts/lib/desktop-flavor.ts holds the installer side; keep the two in step.
const DESKTOP_FLAVOR_ENV = "T3CODE_DESKTOP_FLAVOR";

export interface DesktopFlavor {
  readonly id: "blabs";
  readonly baseName: string;
  readonly homeDirectoryName: string;
  readonly userDataDirectoryName: string;
  readonly appUserModelId: string;
  readonly releasesUrl: string;
}

// Blabs: BolaLabs' unofficial fork of T3 Code. Its own name keeps T3 Tools' marks out of it.
export const BLABS_FLAVOR: DesktopFlavor = {
  id: "blabs",
  baseName: "Blabs",
  homeDirectoryName: ".blabs",
  userDataDirectoryName: "blabs",
  appUserModelId: "com.bolalabs.blabs",
  // fork/publish.ps1 rewrites BLABS_REPOSITORY in apps/web/src/fork/blabs.ts; keep this in step.
  releasesUrl: "https://github.com/brunobola/blabs/releases",
};

export function resolveDesktopFlavor(value: string | undefined): DesktopFlavor | undefined {
  return value?.trim().toLowerCase() === BLABS_FLAVOR.id ? BLABS_FLAVOR : undefined;
}

function readStampedFlavor(appPath: string): string | undefined {
  try {
    const raw = NodeFS.readFileSync(NodePath.join(appPath, "package.json"), "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || !("t3codeFlavor" in parsed)) {
      return undefined;
    }
    return typeof parsed.t3codeFlavor === "string" ? parsed.t3codeFlavor : undefined;
  } catch {
    return undefined;
  }
}

function writeIfMissing(filePath: string, content: string) {
  try {
    NodeFS.mkdirSync(NodePath.dirname(filePath), { recursive: true });
    NodeFS.writeFileSync(filePath, content, { flag: "wx" });
  } catch (error) {
    if (!(error instanceof Error) || !("code" in error) || error.code !== "EEXIST") throw error;
  }
}

export interface PrepareDesktopFlavorInput {
  readonly app: {
    readonly isPackaged: boolean;
    getAppPath(): string;
    setAsDefaultProtocolClient(protocol: string, path?: string, args?: string[]): boolean;
  };
  readonly env: NodeJS.ProcessEnv;
  readonly homeDirectory: string;
}

/**
 * Runs before any Effect config is read. Packaged builds carry the flavor in package.json;
 * `T3CODE_DESKTOP_FLAVOR=labs` selects it in development.
 */
export function prepareDesktopFlavor(input: PrepareDesktopFlavorInput): DesktopFlavor | undefined {
  const stamped = input.app.isPackaged ? readStampedFlavor(input.app.getAppPath()) : undefined;
  const flavor = resolveDesktopFlavor(stamped ?? input.env[DESKTOP_FLAVOR_ENV]);
  if (flavor === undefined) return undefined;

  input.env[DESKTOP_FLAVOR_ENV] = flavor.id;
  input.env.T3CODE_HOME ||= NodePath.join(input.homeDirectory, flavor.homeDirectoryName);
  input.env.T3CODE_DESKTOP_APP_USER_MODEL_ID ||= flavor.appUserModelId;

  // Clerk registers the shared renderer scheme as the OS handler on every launch. The official
  // app owns t3code:// links, so this build must never take them over.
  input.app.setAsDefaultProtocolClient = () => false;

  // First launch: no local server (the official app's server is the remote) and no `t3` on PATH.
  const stateDir = NodePath.join(input.env.T3CODE_HOME, "userdata");
  writeIfMissing(
    NodePath.join(stateDir, "desktop-settings.json"),
    `${JSON.stringify({ localEnvironmentEnabled: false }, null, 2)}\n`,
  );
  writeIfMissing(NodePath.join(stateDir, "cli-command-first-launch"), "");
  return flavor;
}
