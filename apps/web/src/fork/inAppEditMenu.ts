import { showContextMenuFallback } from "../contextMenuFallback";

// Fork-only (Blabs). With in-app menus on, main hands its text editing menu (spelling, links,
// Cut, Copy, Paste) here instead of drawing it natively, and runs the item chosen
// (apps/desktop/src/fork/inAppEditMenu.ts). The menu opens where the right-click happened.

let pointer = { x: 0, y: 0 };
let listening = false;

function keyboardPosition(): { x: number; y: number } {
  const rect = document.activeElement?.getBoundingClientRect();
  return rect ? { x: rect.left + 8, y: rect.top + Math.min(rect.height, 32) } : pointer;
}

export function syncInAppEditMenu(enabled: boolean): void {
  const bridge = window.desktopBridge?.forkEditMenu;
  if (!bridge) return;
  if (!listening) {
    listening = true;
    document.addEventListener(
      "contextmenu",
      (event) => {
        pointer = { x: event.clientX, y: event.clientY };
      },
      { capture: true, passive: true },
    );
    bridge.onShow(({ requestId, items, source }) => {
      const position = source === "keyboard" ? keyboardPosition() : pointer;
      void showContextMenuFallback(items, position, source).then((itemId) =>
        bridge.choose(requestId, itemId),
      );
    });
  }
  bridge.setEnabled(enabled);
}
