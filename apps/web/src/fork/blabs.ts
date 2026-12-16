import { APP_BASE_NAME } from "../branding";

// Fork-only. Must match BLABS_FLAVOR.baseName in apps/desktop/src/app/DesktopFlavor.ts.
export const BLABS_APP_NAME = "Blabs";

/** True inside the Blabs desktop app (the fork's build), false on the official app and the web. */
export const isBlabsDesktop = APP_BASE_NAME === BLABS_APP_NAME;

// fork/publish.ps1 rewrites this line to the public repository when it is created.
export const BLABS_REPOSITORY = "brunobola/blabs";

/** Where Blabs' boot error page sends people, instead of T3 Code's download page and issues. */
export const BLABS_BOOT_LINKS = isBlabsDesktop
  ? {
      download: `https://github.com/${BLABS_REPOSITORY}/releases/latest`,
      issue: `https://github.com/${BLABS_REPOSITORY}/issues/new`,
    }
  : null;

/** For upstream copy that names the app in use: Blabs shows its own name in every language. */
export const withAppName = (text: string) =>
  isBlabsDesktop ? text.replaceAll("T3 Code", BLABS_APP_NAME) : text;
