import { describe, expect, it, vi } from "vite-plus/test";

// branding.ts reads the desktop bridge once, at import, so each case imports a fresh copy.
async function importWithBridgeName(baseName: string | undefined) {
  vi.resetModules();
  vi.stubGlobal(
    "window",
    baseName === undefined
      ? {}
      : {
          desktopBridge: {
            getAppBranding: () => ({ baseName, stageLabel: "", displayName: baseName }),
          },
        },
  );
  try {
    return await import("./blabs");
  } finally {
    vi.unstubAllGlobals();
  }
}

describe("isBlabsDesktop", () => {
  it.each([
    { app: "the Blabs desktop app", baseName: "Blabs", expected: true },
    { app: "the official desktop app", baseName: "T3 Code", expected: false },
    { app: "the web app", baseName: undefined, expected: false },
  ])("is $expected in $app", async ({ baseName, expected }) => {
    const { isBlabsDesktop } = await importWithBridgeName(baseName);
    expect(isBlabsDesktop).toBe(expected);
  });
});
