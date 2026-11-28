import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { BUTTON_HEIGHT, buttonBox } from "./buttonShape.ts";

const SRC = dirname(fileURLToPath(import.meta.url));

test("a button with its glyph alone is a square as tall as the others", () => {
  assert.deepEqual(buttonBox({ glyphAlone: true }), { width: BUTTON_HEIGHT, paddingHorizontal: 0, flexGrow: 0 });
  assert.deepEqual(buttonBox({ glyphAlone: true, wide: true }), { width: BUTTON_HEIGHT, paddingHorizontal: 0, flexGrow: 0 });
});

test("a worded button keeps its padding and grows unless it may not", () => {
  assert.deepEqual(buttonBox({ glyphAlone: false }), { paddingHorizontal: 16, flexGrow: 1 });
  assert.deepEqual(buttonBox({ glyphAlone: false, wide: false }), { paddingHorizontal: 16, flexGrow: 0 });
});

test("a snug row keeps its narrow buttons", () => {
  assert.deepEqual(buttonBox({ glyphAlone: true, snug: true, wide: false }), { paddingHorizontal: 8, flexGrow: 0 });
});

test("More is always the glyph alone, whatever the card passes", () => {
  const menu = readFileSync(join(SRC, "CardMenu.tsx"), "utf8");
  const more = /<Button label=\{t\("more\.title"\)\}[^>]*\/>/.exec(menu)?.[0] ?? "";
  assert.match(more, /\bglyphOnly(?!=)/);
});

test("on the job page Run now stands at its own width beside More", () => {
  const page = readFileSync(join(SRC, "screens", "JobLive.tsx"), "utf8");
  const run = page.slice(page.indexOf('label={job.running ? t("jobs.cancelRun")'), page.indexOf("<CardMenu items={menu} />"));
  assert.match(run, /wide=\{false\}/);
});

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "glimstone" ? [] : sources(path);
    return entry.name.endsWith(".tsx") ? [path] : [];
  });
}

// A job card's last-run line says the job never ran, which is the job's
// status and not an empty list.
const STATUS_LINES = new Set(["jobs.historyEmpty"]);

test("every list or card that holds nothing says so as an empty state", () => {
  const plain = /<(Body|Caption)\b[^>]*>\{t\("([\w.]*(?:none|None|empty|Empty|nothing|noJobs)[\w.]*)"/g;
  const found: string[] = [];
  for (const file of [resolve(SRC, "..", "App.tsx"), ...sources(SRC)]) {
    for (const m of readFileSync(file, "utf8").matchAll(plain)) {
      if (!STATUS_LINES.has(m[2]!)) found.push(`${file.slice(SRC.length - 3)}: ${m[2]}`);
    }
  }
  assert.deepEqual(found, []);
});
