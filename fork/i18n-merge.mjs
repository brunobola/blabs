#!/usr/bin/env node
// Git merge driver for the GT catalogs: keys are hashes of the English text, so a three-way merge
// by key is always safe. The original wins ties and keeps its order; keys only the fork added go
// last. Git runs `node fork/i18n-merge.mjs %O %A %B` and reads %A; i18n:check verifies it after.
import * as NodeFS from "node:fs";

const [basePath, oursPath, theirsPath] = process.argv.slice(2);
if (!basePath || !oursPath || !theirsPath) {
  console.error("usage: i18n-merge.mjs <base> <ours> <theirs>");
  process.exit(2);
}

const read = (file) => {
  const text = NodeFS.readFileSync(file, "utf8");
  return text.trim() === "" ? {} : JSON.parse(text);
};

let base, ours, theirs;
try {
  [base, ours, theirs] = [read(basePath), read(oursPath), read(theirsPath)];
} catch (error) {
  // Not valid JSON on some side: leave it to git's normal conflict handling.
  console.error(`i18n-merge: ${error.message}`);
  process.exit(1);
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const has = (object, key) => Object.hasOwn(object, key);
const merged = Object.create(null);

for (const [key, value] of Object.entries(theirs)) {
  // The fork removed a string the original left alone (the fork reworded it).
  if (has(base, key) && !has(ours, key) && same(value, base[key])) continue;
  const oursChangedIt = has(ours, key) && has(base, key) && !same(ours[key], base[key]);
  const theirsKeptIt = has(base, key) && same(value, base[key]);
  merged[key] = oursChangedIt && theirsKeptIt ? ours[key] : value;
}
for (const [key, value] of Object.entries(ours)) {
  if (has(merged, key)) continue;
  // In base but gone from theirs: the original removed the string. Drop it unless the fork
  // retranslated it, which would mean the fork still cares about it.
  if (has(base, key) && same(value, base[key])) continue;
  merged[key] = value;
}

// Same layout as `vp fmt`: objects open one key per line, arrays stay on one line when they fit
// in 100 columns. Anything else would leave a formatting diff after every merge.
const PRINT_WIDTH = 100;
const print = (value, indent, prefixLength) => {
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    const inline = `[${value.map((item) => print(item, indent, 0)).join(", ")}]`;
    if (!inline.includes("\n") && indent.length + prefixLength + inline.length <= PRINT_WIDTH) {
      return inline;
    }
    const inner = `${indent}  `;
    return `[\n${value.map((item) => `${inner}${print(item, inner, 0)}`).join(",\n")}\n${indent}]`;
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value);
    if (entries.length === 0) return "{}";
    const inner = `${indent}  `;
    const lines = entries.map(([key, item]) => {
      const prefix = `${JSON.stringify(key)}: `;
      return `${inner}${prefix}${print(item, inner, prefix.length + 1)}`;
    });
    return `{\n${lines.join(",\n")}\n${indent}}`;
  }
  return JSON.stringify(value);
};

NodeFS.writeFileSync(oursPath, `${print(merged, "", 0)}\n`);
