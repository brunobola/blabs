import type { ContextMenuItem } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { buildBulkTitleRegenerationContextMenuItem } from "../components/Sidebar.logic";
import { buildThreadActionMenuItems } from "../components/threadActionMenu.logic";
import { FORK_MENU_ICON_PATHS } from "./menuIconPaths";
import { MENU_ITEM_ICONS, withForkMenuIcons } from "./menuIcons";

const iconsOf = (items: readonly ContextMenuItem<string>[]) =>
  items.map((item) => [item.id, item.icon ?? null]);

// The sidebar's multi-select menu, as Sidebar.tsx builds it.
const multiSelectMenu: ContextMenuItem<string>[] = [
  { id: "unpin", label: "Unpin (2)" },
  { id: "settle", label: "Settle (2)" },
  {
    id: "snooze",
    label: "Snooze (2)",
    children: [
      { id: "snooze:tomorrow", label: "Tomorrow", detail: "9:00" },
      { id: "snooze:custom", label: "Custom…", separatorBefore: true },
    ],
  },
  buildBulkTitleRegenerationContextMenuItem({ supportedCount: 2, actionableCount: 2 })!,
  { id: "mark-unread", label: "Mark unread (2)" },
  { id: "delete", label: "Delete (2)", destructive: true },
];

describe("withForkMenuIcons", () => {
  it("gives every row of the multi-select menu an icon and leaves the snooze presets alone", () => {
    const menu = withForkMenuIcons(multiSelectMenu, true);
    expect(iconsOf(menu)).toEqual([
      ["unpin", "pin-off"],
      ["settle", "circle-check"],
      ["snooze", "clock"],
      ["regenerate-title", "refresh-cw"],
      ["mark-unread", "mail-open"],
      ["delete", "trash"],
    ]);
    expect(menu[2]!.children).toEqual(multiSelectMenu[2]!.children);
  });

  it("completes the project folder menu, whose upstream rows are half iconed", () => {
    const menu = withForkMenuIcons(
      [
        { id: "new-thread", label: "New thread" },
        { id: "copy-path", label: "Copy path" },
        { id: "pin", label: "Pin project", icon: "pin" },
        { id: "project-settings", label: "Project settings", icon: "settings" },
      ],
      true,
    );
    expect(iconsOf(menu)).toEqual([
      ["new-thread", "message-square-plus"],
      ["copy-path", "copy"],
      ["pin", "pin"],
      ["project-settings", "settings"],
    ]);
  });

  it("leaves a menu alone when one of its rows has no known icon", () => {
    const fileMenu = [
      { id: "open-preview", label: "Open preview" },
      { id: "something-new", label: "Something upstream added" },
    ];
    expect(withForkMenuIcons(fileMenu, true)).toEqual(fileMenu);
  });

  it("completes menus upstream draws without icons, such as the terminal's", () => {
    const menu = withForkMenuIcons(
      [
        { id: "add-to-chat", label: "Add to chat" },
        { id: "copy", label: "Copy" },
        { id: "paste", label: "Paste" },
        { id: "select-all", label: "Select all" },
        { id: "scroll-to-bottom", label: "Jump to latest", separatorBefore: true },
      ],
      true,
    );
    expect(iconsOf(menu)).toEqual([
      ["add-to-chat", "message-square-plus"],
      ["copy", "copy"],
      ["paste", "clipboard-paste"],
      ["select-all", "text-select"],
      ["scroll-to-bottom", "arrow-down-to-line"],
    ]);
  });

  it("names only icons the menus can draw", () => {
    // contextMenuFallback.ts's own set; the fork adds the rest in menuIconPaths.ts.
    const upstream = new Set(
      "archive check timer chevron-right circle-check clock pencil copy folder git-branch hash mail-open message-square message-square-plus pin pin-off refresh-cw settings user-plus monitor-up folder-plus folder-tree text-search trash".split(
        " ",
      ),
    );
    const missing = [...MENU_ITEM_ICONS.values()].filter(
      (name) => !upstream.has(name) && !(name in FORK_MENU_ICON_PATHS),
    );
    expect(missing).toEqual([]);
  });

  it("keeps upstream's own icons and checkable rows", () => {
    const threadMenu = buildThreadActionMenuItems({
      canOperate: true,
      branch: "main",
      projectFilter: null,
      isPinned: false,
      isSettled: false,
      autoSettleEnabled: true,
      isSnoozed: false,
      canSnoozeNow: true,
      isRegeneratingTitle: false,
      isRunning: false,
      hasCompletedRun: true,
      supports: {
        settlement: true,
        autoSettleOptOut: true,
        snooze: true,
        pinning: true,
        titleRegeneration: true,
      },
      snoozePresets: [],
    });
    expect(withForkMenuIcons(threadMenu, true)).toEqual(threadMenu);
  });

  it("changes nothing outside Blabs", () => {
    expect(withForkMenuIcons(multiSelectMenu, false)).toBe(multiSelectMenu);
  });
});
