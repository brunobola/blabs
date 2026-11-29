import type { DesktopBridge } from "@t3tools/contracts";
import { ipcRenderer } from "electron";

import * as Channels from "./sessionManagerChannels.ts";

/** Spread into the preload bridge: the `sessionManager` key exists only when main says so (Blabs). */
export function sessionManagerBridge(): Pick<DesktopBridge, "sessionManager"> {
  let available = false;
  try {
    available = ipcRenderer.sendSync(Channels.SESSION_MANAGER_AVAILABLE_CHANNEL) === true;
  } catch {}
  if (!available) return {};
  return {
    sessionManager: {
      getState: () => ipcRenderer.invoke(Channels.SESSION_MANAGER_GET_STATE_CHANNEL),
      run: (action) => ipcRenderer.invoke(Channels.SESSION_MANAGER_RUN_CHANNEL, action),
      openTerminal: (flow) =>
        ipcRenderer.invoke(Channels.SESSION_MANAGER_OPEN_TERMINAL_CHANNEL, flow),
    },
  };
}
