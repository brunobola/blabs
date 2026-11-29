// Renders the Blabs icon set from assets/fork/blabs-icon.svg into assets/fork/.
// Run from the repository root after changing the SVG, then commit the results:
//   node fork/brand/generate-icons.mjs
// Needs the repository's Node (it imports TypeScript) and installed dependencies (sharp).
import * as NodeFS from "node:fs";
import * as NodeModule from "node:module";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import { encodePngIco, WINDOWS_ICON_SIZES } from "../../scripts/lib/icon-export.ts";

const repoRoot = NodeURL.fileURLToPath(new URL("../..", import.meta.url));
const sharp = NodeModule.createRequire(NodePath.join(repoRoot, "scripts/package.json"))("sharp");
const outDir = NodePath.join(repoRoot, "assets/fork");
const source = NodeFS.readFileSync(NodePath.join(outDir, "blabs-icon.svg"), "utf8");

// Small renditions get a larger mark so the "b" and its ball stay distinct at 16 px.
const SMALL_SIZE = 32;
const smallSource = source.replace(
  '<g id="blabs-mark">',
  '<g id="blabs-mark" transform="translate(512 507) scale(1.12) translate(-512 -507)">',
);

async function render(size, { fullBleed = false } = {}) {
  let svg = size <= SMALL_SIZE ? smallSource : source;
  // iOS masks the apple-touch icon itself, so that one fills its square.
  if (fullBleed) svg = svg.replace(/ rx="23\d"/, "").replace(/<rect x="4"[^>]*\/>/, "");
  return sharp(Buffer.from(svg), { density: (72 * size) / 1024 })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toBuffer();
}

// macOS pre-Tahoe safe area: an 824 px body inset 100 px, with a soft shadow below it.
async function renderMac() {
  const body = await render(824);
  const shadow = await sharp({
    create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([
      {
        input: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect x="100" y="112" width="824" height="824" rx="185" fill="#000" fill-opacity="0.35"/></svg>',
        ),
      },
    ])
    .blur(14)
    .png()
    .toBuffer();
  return sharp(shadow)
    .composite([{ input: body, left: 100, top: 100 }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function ico() {
  const images = [];
  for (const size of WINDOWS_ICON_SIZES) images.push({ size, contents: await render(size) });
  return encodePngIco(images);
}

NodeFS.mkdirSync(outDir, { recursive: true });
const outputs = {
  "blabs-universal-1024.png": await render(1024),
  "blabs-macos-1024.png": await renderMac(),
  "blabs-windows.ico": await ico(),
  "blabs-web-favicon.ico": await ico(),
  "blabs-web-favicon-16x16.png": await render(16),
  "blabs-web-favicon-32x32.png": await render(32),
  "blabs-web-apple-touch-180.png": await render(180, { fullBleed: true }),
  "blabs-web-icon-192x192.png": await render(192),
  "blabs-web-icon-512x512.png": await render(512),
};
for (const [name, contents] of Object.entries(outputs)) {
  NodeFS.writeFileSync(NodePath.join(outDir, name), contents);
  console.log(`wrote assets/fork/${name}`);
}
