import { APP_BASE_NAME } from "../branding";

// Fork-only. Must match BLABS_FLAVOR.baseName in apps/desktop/src/app/DesktopFlavor.ts.
export const BLABS_APP_NAME = "Blabs";

/** True inside the Blabs desktop app (the fork's build), false on the official app and the web. */
export const isBlabsDesktop = APP_BASE_NAME === BLABS_APP_NAME;
