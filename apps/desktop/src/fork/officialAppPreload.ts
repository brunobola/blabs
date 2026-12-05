import type { DesktopOfficialAppBridge } from "@t3tools/contracts";
import type { IpcRenderer } from "electron";

import * as IpcChannels from "../ipc/channels.ts";
import {
  BLABS_APP_NAME,
  OFFICIAL_APP_CREATE_PAIRING_CHANNEL,
  OFFICIAL_APP_DETECT_CHANNEL,
  OFFICIAL_APP_LAUNCH_CHANNEL,
  OFFICIAL_APP_LIST_THEMES_CHANNEL,
  OFFICIAL_APP_TRASH_THEME_CHANNEL,
} from "./officialAppChannels.ts";

/** Fork-only: spreads `officialApp` into the bridge in the Blabs build, nothing elsewhere. */
export function forkOfficialAppBridge(ipcRenderer: IpcRenderer): {
  readonly officialApp?: DesktopOfficialAppBridge;
} {
  let baseName: unknown;
  try {
    const branding: unknown = ipcRenderer.sendSync(IpcChannels.GET_APP_BRANDING_CHANNEL);
    baseName =
      typeof branding === "object" && branding !== null && "baseName" in branding
        ? branding.baseName
        : undefined;
  } catch {
    return {};
  }
  if (baseName !== BLABS_APP_NAME) return {};
  const officialApp: DesktopOfficialAppBridge = {
    detect: () => ipcRenderer.invoke(OFFICIAL_APP_DETECT_CHANNEL),
    launch: () => ipcRenderer.invoke(OFFICIAL_APP_LAUNCH_CHANNEL),
    createPairing: () => ipcRenderer.invoke(OFFICIAL_APP_CREATE_PAIRING_CHANNEL),
    listInstalledThemes: () => ipcRenderer.invoke(OFFICIAL_APP_LIST_THEMES_CHANNEL),
    trashInstalledTheme: (themeId) => ipcRenderer.invoke(OFFICIAL_APP_TRASH_THEME_CHANNEL, themeId),
  };
  return { officialApp };
}
