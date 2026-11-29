// Fork-only: the install identity of a flavored desktop build. apps/desktop/src/app/DesktopFlavor.ts
// holds the runtime side; its appUserModelId must equal appId so the Start menu shortcut matches.
export const DESKTOP_FLAVOR_ENV = "T3CODE_DESKTOP_FLAVOR";

export interface DesktopBuildFlavor {
  readonly id: "labs";
  readonly productName: string;
  readonly appId: string;
  readonly artifactName: string;
}

export const LABS_BUILD_FLAVOR: DesktopBuildFlavor = {
  id: "labs",
  productName: "T3 Code Labs",
  appId: "com.t3codelabs.desktop",
  artifactName: "T3-Code-Labs-${version}-${arch}.${ext}",
};

export function resolveDesktopBuildFlavor(value: string | undefined) {
  return value?.trim().toLowerCase() === LABS_BUILD_FLAVOR.id ? LABS_BUILD_FLAVOR : undefined;
}
