// Fork-only: the install identity of a flavored desktop build. apps/desktop/src/app/DesktopFlavor.ts
// holds the runtime side; its appUserModelId must equal appId so the Start menu shortcut matches.
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

export const DESKTOP_FLAVOR_ENV = "T3CODE_DESKTOP_FLAVOR";
// owner/repo of the public GitHub repository whose releases a flavored build updates from.
export const BLABS_UPDATE_REPOSITORY_ENV = "BLABS_UPDATE_REPOSITORY";
// An unsigned build's updates are checked only against the sha512 in latest.yml, so whoever can
// publish releases on that repository can ship code to every install. It must be accepted on purpose.
export const BLABS_ALLOW_UNSIGNED_UPDATES_ENV = "BLABS_ALLOW_UNSIGNED_UPDATES";

export interface DesktopBuildFlavor {
  readonly id: "blabs";
  readonly productName: string;
  readonly packageName: string;
  readonly appId: string;
  readonly artifactName: string;
}

export const BLABS_BUILD_FLAVOR: DesktopBuildFlavor = {
  id: "blabs",
  productName: "Blabs",
  // Sets the install folder (%LOCALAPPDATA%/Programs/blabs) and the updater cache name.
  packageName: "blabs",
  appId: "com.bolalabs.blabs",
  artifactName: "Blabs-${version}-${arch}.${ext}",
};

export function resolveDesktopBuildFlavor(value: string | undefined) {
  return value?.trim().toLowerCase() === BLABS_BUILD_FLAVOR.id ? BLABS_BUILD_FLAVOR : undefined;
}

export class InvalidFlavorUpdateRepositoryError extends Schema.TaggedError<InvalidFlavorUpdateRepositoryError>()(
  "InvalidFlavorUpdateRepositoryError",
  { value: Schema.String },
) {
  override get message() {
    return `${BLABS_UPDATE_REPOSITORY_ENV} must be owner/repo, got "${this.value}".`;
  }
}

/**
 * The publish config of a flavored build. It reads only its own variable, never the official
 * GITHUB_REPOSITORY or T3CODE_DESKTOP_UPDATE_REPOSITORY, so it cannot point at T3 Code's feed.
 * Without the variable the build has no feed (null), and updates stay manual.
 */
export class UnsignedFlavorUpdatesError extends Schema.TaggedError<UnsignedFlavorUpdatesError>()(
  "UnsignedFlavorUpdatesError",
  { repository: Schema.String },
) {
  override get message() {
    return `An unsigned build cannot update from ${this.repository} unless ${BLABS_ALLOW_UNSIGNED_UPDATES_ENV}=true: without a code signature, anyone who can publish releases there can ship code to every install.`;
  }
}

export const resolveFlavorPublishConfig = Effect.fn("resolveFlavorPublishConfig")(function* (
  signed: boolean,
) {
  const raw = Option.getOrUndefined(
    yield* Config.String(BLABS_UPDATE_REPOSITORY_ENV).pipe(Config.option),
  )?.trim();
  if (!raw) return null;

  const match = /^([\w.-]+)\/([\w.-]+)$/.exec(raw);
  if (!match?.[1] || !match[2]) {
    return yield* new InvalidFlavorUpdateRepositoryError({ value: raw });
  }
  const allowUnsigned = yield* Config.Boolean(BLABS_ALLOW_UNSIGNED_UPDATES_ENV).pipe(
    Config.withDefault(false),
  );
  if (!signed && !allowUnsigned) {
    return yield* new UnsignedFlavorUpdatesError({ repository: raw });
  }
  // An explicit channel stops electron-builder from naming the feed after the version's
  // prerelease tag (-blabs.N would give blabs.yml); the app reads latest.yml.
  return [
    {
      provider: "github" as const,
      owner: match[1],
      repo: match[2],
      releaseType: "release" as const,
      channel: "latest" as const,
    },
  ];
});
