import assert from "node:assert/strict";
import { test } from "node:test";
import { fullness, usageShown } from "./usage.ts";

const lines: Record<string, string> = {
  "targets.spaceFree": "{free} of {total} free",
  "targets.spaceUsed": "{used} in use",
  "targets.spaceTotal": "{total} in total",
};
const t = (key: string, vars?: Record<string, string | number>) =>
  (lines[key] ?? key).replace(/\{(\w+)\}/g, (_, name: string) => String(vars?.[name] ?? ""));

test("a target that cannot say how full it is shows nothing", () => {
  assert.equal(usageShown({ supported: false }, t, "en"), null);
});

test("a target that answered without a figure shows nothing", () => {
  assert.equal(usageShown({ supported: true }, t, "en"), null);
});

test("an account without a quota shows what it holds", () => {
  assert.deepEqual(usageShown({ supported: true, used: 3 * 1024 ** 3 }, t, "en"), { line: "3.0\u00a0GB in use" });
});

test("a figure is written the way the language does", () => {
  assert.deepEqual(usageShown({ supported: true, used: 3 * 1024 ** 3 }, t, "de"), { line: "3,0\u00a0GB in use" });
});

test("a disk shows its bar with what is used and what is free", () => {
  assert.deepEqual(usageShown({ supported: true, total: 1000, free: 400 }, t, "en"), {
    split: { used: "600\u00a0B in use", free: "400\u00a0B of 1,000\u00a0B free" },
    meter: { done: 600, total: 1000, fullness: "fine" },
  });
});

test("a bar turns to a warning at three quarters and to a failure at nine tenths", () => {
  assert.equal(fullness(749, 1000), "fine");
  assert.equal(fullness(750, 1000), "filling");
  assert.equal(fullness(899, 1000), "filling");
  assert.equal(fullness(900, 1000), "full");
  assert.equal(fullness(0, 0), "fine");
});
