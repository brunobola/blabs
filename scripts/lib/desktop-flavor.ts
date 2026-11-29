// Fork-only: the install identity of a flavored desktop build. apps/desktop/src/app/DesktopFlavor.ts
// holds the runtime side; its appUserModelId must equal appId so the Start menu shortcut matches.
export const DESKTOP_FLAVOR_ENV = "T3CODE_DESKTOP_FLAVOR";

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
