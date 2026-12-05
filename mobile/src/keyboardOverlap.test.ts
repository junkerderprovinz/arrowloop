import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// Android does not shrink a Modal for the keyboard, so a dialog with a field
// in it has to rise by what the keyboard covers or the field is typed blind.

const MOBILE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const COMPONENT = /^(?:export )?function \w+/gm;

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "glimstone" ? [] : sources(path);
    return entry.name.endsWith(".tsx") && !entry.name.includes(".test.") ? [path] : [];
  });
}

/** Each top-level function of a file with its name and its text. */
function components(text: string): { name: string; body: string }[] {
  const starts = [...text.matchAll(COMPONENT)];
  return starts.map((m, i) => ({
    name: m[0].replace(/^(?:export )?function /, ""),
    body: text.slice(m.index, starts[i + 1]?.index ?? text.length),
  }));
}

test("every dialog that can hold a field rises above the keyboard", () => {
  const blind: string[] = [];
  for (const file of [join(MOBILE, "App.tsx"), ...sources(join(MOBILE, "src"))]) {
    for (const { name, body } of components(readFileSync(file, "utf8"))) {
      if (!body.includes("<Modal")) continue;
      const field = body.includes("<TextInput") || body.includes("{children}");
      if (field && !body.includes("useKeyboardOverlap(")) blind.push(`${file.slice(MOBILE.length + 1)}: ${name}`);
    }
  }
  assert.deepEqual(blind, []);
});
