import type { ContextMenuItem, DesktopOfficialAppBridge } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { useEffect, useState } from "react";

import { stackedThreadToast, toastManager } from "../components/ui/toast";
import { contextMenuSourceOf } from "../contextMenuSource";
import { readLocalApi } from "../localApi";
import type { ThemeDefinition } from "../themePalette";
import { isBlabsDesktop } from "./blabs";

// Fork-only (Blabs). The official server publishes the themes in ~/.t3/userdata/themes and has no
// way to delete one, so Blabs moves the file to the Recycle Bin from the desktop app. The server
// watches the folder and drops the theme; restoring the file brings it back.

const NO_THEMES: ReadonlySet<string> = new Set();

const officialAppBridge = (): DesktopOfficialAppBridge | undefined =>
  isBlabsDesktop ? window.desktopBridge?.officialApp : undefined;

/** Ids of the listed themes whose files are in the official app's themes folder on this PC. */
export function useOfficialInstalledThemeIds(
  themes: ReadonlyArray<ThemeDefinition>,
): ReadonlySet<string> {
  const [installed, setInstalled] = useState(NO_THEMES);
  const themeKey = themes.map((theme) => theme.id).join("\n");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reads the themes folder on disk through the desktop bridge whenever the published list changes
  useEffect(() => {
    const bridge = officialAppBridge();
    if (bridge === undefined || themeKey === "") return;
    let current = true;
    bridge.listInstalledThemes().then(
      (ids) => {
        if (current) setInstalled(new Set(ids));
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [themeKey]);
  return installed;
}

export function useTrashOfficialTheme() {
  const gt = useGT();
  return async (theme: ThemeDefinition): Promise<void> => {
    const bridge = officialAppBridge();
    if (bridge === undefined) return;
    const result = await bridge
      .trashInstalledTheme(theme.id)
      .catch(() => ({ state: "failed" as const }));
    if (result.state === "trashed") {
      toastManager.add({
        type: "success",
        title: gt`Moved ${{ label: theme.label }} to the Recycle Bin`,
        description: gt`Restore its file from the Recycle Bin to bring the theme back.`,
      });
      return;
    }
    toastManager.add(
      stackedThreadToast({
        type: "error",
        title: gt`Could not remove ${{ label: theme.label }}`,
        description:
          result.state === "not-found"
            ? gt`Its file is no longer in the themes folder on this PC.`
            : gt`Close any program that has the theme file open, then try again.`,
      }),
    );
  };
}

type ThemeCardAction = "use" | "duplicate" | "edit" | "export" | "remove";

/** The right-click menu of a theme card in Blabs, built from the actions the card offers. */
export function useThemeCardContextMenu() {
  const gt = useGT();
  return (
    event: Parameters<typeof contextMenuSourceOf>[0] & {
      readonly clientX: number;
      readonly clientY: number;
      readonly preventDefault: () => void;
    },
    actions: Partial<Record<ThemeCardAction, (() => void) | undefined>>,
  ) => {
    if (!isBlabsDesktop) return;
    const api = readLocalApi();
    if (api === undefined) return;
    event.preventDefault();
    const items: ContextMenuItem<ThemeCardAction>[] = [];
    if (actions.use) items.push({ id: "use", label: gt`Use theme`, icon: "palette" });
    if (actions.duplicate) items.push({ id: "duplicate", label: gt`Duplicate`, icon: "copy" });
    if (actions.edit) items.push({ id: "edit", label: gt`Edit`, icon: "pencil" });
    if (actions.export) items.push({ id: "export", label: gt`Export file`, icon: "upload" });
    if (actions.remove) {
      items.push({
        id: "remove",
        label: gt`Remove`,
        icon: "trash",
        destructive: true,
        separatorBefore: true,
      });
    }
    void api.contextMenu
      .show(items, { x: event.clientX, y: event.clientY }, contextMenuSourceOf(event))
      .then((picked) => (picked === null ? undefined : actions[picked]?.()));
  };
}
