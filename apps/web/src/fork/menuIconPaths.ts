// Fork-only. Extra context menu icons, drawn by contextMenuFallback.ts in both the in-app and the
// native menus. Paths from lucide-react (ISC), the set the app's own icons come from; polylines
// are written as paths because the native rasterizer draws only path, line, circle and rect.
export const FORK_MENU_ICON_PATHS: Record<
  string,
  ReadonlyArray<{ tag: string; attrs: Record<string, string> }>
> = {
  palette: [
    {
      tag: "path",
      attrs: {
        d: "M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z",
      },
    },
    { tag: "circle", attrs: { cx: "13.5", cy: "6.5", r: ".5" } },
    { tag: "circle", attrs: { cx: "17.5", cy: "10.5", r: ".5" } },
    { tag: "circle", attrs: { cx: "6.5", cy: "12.5", r: ".5" } },
    { tag: "circle", attrs: { cx: "8.5", cy: "7.5", r: ".5" } },
  ],
  upload: [
    { tag: "path", attrs: { d: "M12 3v12" } },
    { tag: "path", attrs: { d: "m17 8-5-5-5 5" } },
    { tag: "path", attrs: { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" } },
  ],
  download: [
    { tag: "path", attrs: { d: "M12 15V3" } },
    { tag: "path", attrs: { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" } },
    { tag: "path", attrs: { d: "m7 10 5 5 5-5" } },
  ],
  image: [
    { tag: "rect", attrs: { width: "18", height: "18", x: "3", y: "3", rx: "2", ry: "2" } },
    { tag: "circle", attrs: { cx: "9", cy: "9", r: "2" } },
    { tag: "path", attrs: { d: "m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" } },
  ],
  code: [
    { tag: "path", attrs: { d: "m16 18 6-6-6-6" } },
    { tag: "path", attrs: { d: "m8 6-6 6 6 6" } },
  ],
  globe: [
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "10" } },
    { tag: "path", attrs: { d: "M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" } },
    { tag: "path", attrs: { d: "M2 12h20" } },
  ],
  eye: [
    {
      tag: "path",
      attrs: {
        d: "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0",
      },
    },
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "3" } },
  ],
  "at-sign": [
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "4" } },
    { tag: "path", attrs: { d: "M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8" } },
  ],
  "app-window": [
    { tag: "rect", attrs: { x: "2", y: "4", width: "20", height: "16", rx: "2" } },
    { tag: "path", attrs: { d: "M10 4v4" } },
    { tag: "path", attrs: { d: "M2 8h20" } },
    { tag: "path", attrs: { d: "M6 4v4" } },
  ],
  link: [
    { tag: "path", attrs: { d: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" } },
    { tag: "path", attrs: { d: "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" } },
  ],
  unlink: [
    {
      tag: "path",
      attrs: {
        d: "m18.84 12.25 1.72-1.71h-.02a5.004 5.004 0 0 0-.12-7.07 5.006 5.006 0 0 0-6.95 0l-1.72 1.71",
      },
    },
    {
      tag: "path",
      attrs: {
        d: "m5.17 11.75-1.71 1.71a5.004 5.004 0 0 0 .12 7.07 5.006 5.006 0 0 0 6.95 0l1.71-1.71",
      },
    },
    { tag: "line", attrs: { x1: "8", x2: "8", y1: "2", y2: "5" } },
    { tag: "line", attrs: { x1: "2", x2: "5", y1: "8", y2: "8" } },
    { tag: "line", attrs: { x1: "16", x2: "16", y1: "19", y2: "22" } },
    { tag: "line", attrs: { x1: "19", x2: "22", y1: "16", y2: "16" } },
  ],
  "external-link": [
    { tag: "path", attrs: { d: "M15 3h6v6" } },
    { tag: "path", attrs: { d: "M10 14 21 3" } },
    { tag: "path", attrs: { d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" } },
  ],
  x: [
    { tag: "path", attrs: { d: "M18 6 6 18" } },
    { tag: "path", attrs: { d: "m6 6 12 12" } },
  ],
  "list-x": [
    { tag: "path", attrs: { d: "M16 5H3" } },
    { tag: "path", attrs: { d: "M11 12H3" } },
    { tag: "path", attrs: { d: "M16 19H3" } },
    { tag: "path", attrs: { d: "m15.5 9.5 5 5" } },
    { tag: "path", attrs: { d: "m20.5 9.5-5 5" } },
  ],
  "arrow-right-to-line": [
    { tag: "path", attrs: { d: "M17 12H3" } },
    { tag: "path", attrs: { d: "m11 18 6-6-6-6" } },
    { tag: "path", attrs: { d: "M21 5v14" } },
  ],
  "circle-x": [
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "10" } },
    { tag: "path", attrs: { d: "m15 9-6 6" } },
    { tag: "path", attrs: { d: "m9 9 6 6" } },
  ],
  "clipboard-paste": [
    { tag: "path", attrs: { d: "M11 14h10" } },
    { tag: "path", attrs: { d: "M16 4h2a2 2 0 0 1 2 2v1.344" } },
    { tag: "path", attrs: { d: "m17 18 4-4-4-4" } },
    { tag: "path", attrs: { d: "M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 1.793-1.113" } },
    { tag: "rect", attrs: { x: "8", y: "2", width: "8", height: "4", rx: "1" } },
  ],
  "text-select": [
    { tag: "path", attrs: { d: "M14 21h1" } },
    { tag: "path", attrs: { d: "M14 3h1" } },
    { tag: "path", attrs: { d: "M19 3a2 2 0 0 1 2 2" } },
    { tag: "path", attrs: { d: "M21 14v1" } },
    { tag: "path", attrs: { d: "M21 19a2 2 0 0 1-2 2" } },
    { tag: "path", attrs: { d: "M21 9v1" } },
    { tag: "path", attrs: { d: "M3 14v1" } },
    { tag: "path", attrs: { d: "M3 9v1" } },
    { tag: "path", attrs: { d: "M5 21a2 2 0 0 1-2-2" } },
    { tag: "path", attrs: { d: "M5 3a2 2 0 0 0-2 2" } },
    { tag: "path", attrs: { d: "M7 12h10" } },
    { tag: "path", attrs: { d: "M7 16h6" } },
    { tag: "path", attrs: { d: "M7 8h8" } },
    { tag: "path", attrs: { d: "M9 21h1" } },
    { tag: "path", attrs: { d: "M9 3h1" } },
  ],
  "arrow-down-to-line": [
    { tag: "path", attrs: { d: "M12 17V3" } },
    { tag: "path", attrs: { d: "m6 11 6 6 6-6" } },
    { tag: "path", attrs: { d: "M19 21H5" } },
  ],
  "archive-restore": [
    { tag: "rect", attrs: { width: "20", height: "5", x: "2", y: "3", rx: "1" } },
    { tag: "path", attrs: { d: "M4 8v11a2 2 0 0 0 2 2h2" } },
    { tag: "path", attrs: { d: "M20 8v11a2 2 0 0 1-2 2h-2" } },
    { tag: "path", attrs: { d: "m9 15 3-3 3 3" } },
    { tag: "path", attrs: { d: "M12 12v9" } },
  ],
  "panel-right": [
    { tag: "rect", attrs: { width: "18", height: "18", x: "3", y: "3", rx: "2" } },
    { tag: "path", attrs: { d: "M15 3v18" } },
  ],
  "eye-off": [
    {
      tag: "path",
      attrs: {
        d: "M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49",
      },
    },
    { tag: "path", attrs: { d: "M14.084 14.158a3 3 0 0 1-4.242-4.242" } },
    {
      tag: "path",
      attrs: {
        d: "M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143",
      },
    },
    { tag: "path", attrs: { d: "m2 2 20 20" } },
  ],
  "volume-x": [
    {
      tag: "path",
      attrs: {
        d: "M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z",
      },
    },
    { tag: "line", attrs: { x1: "22", x2: "16", y1: "9", y2: "15" } },
    { tag: "line", attrs: { x1: "16", x2: "22", y1: "9", y2: "15" } },
  ],
  calendar: [
    { tag: "path", attrs: { d: "M8 2v4" } },
    { tag: "path", attrs: { d: "M16 2v4" } },
    { tag: "rect", attrs: { width: "18", height: "18", x: "3", y: "4", rx: "2" } },
    { tag: "path", attrs: { d: "M3 10h18" } },
  ],
  "calendar-clock": [
    { tag: "path", attrs: { d: "M16 14v2.2l1.6 1" } },
    { tag: "path", attrs: { d: "M16 2v4" } },
    { tag: "path", attrs: { d: "M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5" } },
    { tag: "path", attrs: { d: "M3 10h5" } },
    { tag: "path", attrs: { d: "M8 2v4" } },
    { tag: "circle", attrs: { cx: "16", cy: "16", r: "6" } },
  ],
  infinity: [
    { tag: "path", attrs: { d: "M6 16c5 0 7-8 12-8a4 4 0 0 1 0 8c-5 0-7-8-12-8a4 4 0 1 0 0 8" } },
  ],
  "git-compare": [
    { tag: "circle", attrs: { cx: "18", cy: "18", r: "3" } },
    { tag: "circle", attrs: { cx: "6", cy: "6", r: "3" } },
    { tag: "path", attrs: { d: "M13 6h3a2 2 0 0 1 2 2v7" } },
    { tag: "path", attrs: { d: "M11 18H8a2 2 0 0 1-2-2V9" } },
  ],
  // Upstream names these for the thread menu but has no drawing for them.
  "square-arrow-out-up-right": [
    { tag: "path", attrs: { d: "M21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6" } },
    { tag: "path", attrs: { d: "m21 3-9 9" } },
    { tag: "path", attrs: { d: "M15 3h6v6" } },
  ],
  "square-arrow-down-left": [
    { tag: "rect", attrs: { width: "18", height: "18", x: "3", y: "3", rx: "2" } },
    { tag: "path", attrs: { d: "m16 8-8 8" } },
    { tag: "path", attrs: { d: "M16 16H8V8" } },
  ],
  // The text editing menu that main hands to the in-app menu (apps/desktop/src/fork/inAppEditMenu.ts).
  scissors: [
    { tag: "circle", attrs: { cx: "6", cy: "6", r: "3" } },
    { tag: "path", attrs: { d: "M8.12 8.12 12 12" } },
    { tag: "path", attrs: { d: "M20 4 8.12 15.88" } },
    { tag: "circle", attrs: { cx: "6", cy: "18", r: "3" } },
    { tag: "path", attrs: { d: "M14.8 14.8 20 20" } },
  ],
  "book-plus": [
    { tag: "path", attrs: { d: "M12 7v6" } },
    {
      tag: "path",
      attrs: {
        d: "M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20",
      },
    },
    { tag: "path", attrs: { d: "M9 10h6" } },
  ],
  "rotate-cw": [
    { tag: "path", attrs: { d: "M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" } },
    { tag: "path", attrs: { d: "M21 3v5h-5" } },
  ],
  mail: [
    { tag: "path", attrs: { d: "m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7" } },
    { tag: "rect", attrs: { x: "2", y: "4", width: "20", height: "16", rx: "2" } },
  ],
};
