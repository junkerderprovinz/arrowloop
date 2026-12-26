import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { SHAKE_MS, SHAKE_STEPS } from "./shake.ts";

const css = readFileSync(createRequire(import.meta.url).resolve("@glimstone/core/tokens.css"), "utf8");
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

/** The body of one component or function, up to its closing brace at the start of a line. */
function part(source: string, head: string): string {
  const at = source.indexOf(head);
  assert.ok(at >= 0, `${head} is missing`);
  return source.slice(at, source.indexOf("\n}\n", at));
}

test("a shake passes the same places as the web's", () => {
  const frames = /@keyframes glim-shake \{([\s\S]*?)\n {2}\}/.exec(css.replace(/\r/g, ""))![1]!;
  const at = (percent: string) => Number(new RegExp(`${percent}[^{]*\\{ transform: translateX\\((-?\\d+)(?:px)?\\)`).exec(frames)![1]);
  assert.deepEqual([...SHAKE_STEPS], ["20%", "40%", "60%", "80%", "100%"].map(at));
});

test("a shake takes as long as the web's at every level that moves", () => {
  const web = [...css.matchAll(/--motion-shake-dur: (\d+)(ms|s);/g)].map((m) => Number(m[1]) * (m[2] === "s" ? 1000 : 1));
  assert.deepEqual(web.toSorted((a, b) => a - b), Object.values(SHAKE_MS).toSorted((a, b) => a - b));
  assert.ok(SHAKE_MS.subtle < SHAKE_MS.wild && SHAKE_MS.wild < SHAKE_MS.storm);
});

test("nothing shakes while motion is off, which reduced motion also gives", () => {
  assert.equal(SHAKE_MS.off, 0);
  assert.match(read("./useShake.ts"), /SHAKE_MS\[intensity\]/);
  assert.match(read("./useShake.ts"), /if \(!ms\) return;/);
});

const ui = read("./ui.tsx");

test("a greyed button shakes and does nothing else when pressed", () => {
  const button = part(ui, "export function Button(");
  assert.match(button, /onPress=\{disabled \? shaking\.shake : onPress\}/);
  // A busy one is at work and stays still.
  assert.match(button, /disabled=\{busy \|\| undefined\}/);
  assert.match(button, /android_ripple=\{disabled \? undefined : /);
});

test("a greyed switch shakes together with its words, wherever the row is pressed", () => {
  const toggle = part(ui, "export function Toggle(");
  assert.match(toggle, /onPress=\{shaking\.shake\}/);
  assert.match(toggle, /<Row\b/);
  assert.match(toggle, /onGreyed=\{shaking\.shake\}/);
});

test("a segment of a greyed selector shakes instead of being chosen", () => {
  assert.match(part(ui, "function Segment("), /onPress=\{shut \? shaking\.shake : onPress\}/);
  assert.doesNotMatch(part(ui, "export function Choice<"), /pointerEvents=\{disabled/);
});

test("a field that rests shakes when pressed", () => {
  const field = part(read("./fields.tsx"), "export function Field(");
  assert.match(field, /rests \? <Pressable[^>]*onPress=\{shaking\.shake\}/);
});

test("a screen reader hears that a shaking control is unavailable", () => {
  assert.match(part(ui, "export function GreyPress("), /accessibilityState=\{\{ \.\.\.accessibilityState, disabled: grey \}\}/);
});

test("greyed rows, lists and tiles shake as well", () => {
  for (const file of ["./CardMenu.tsx", "./choiceRow.tsx", "./ColorPicker.tsx", "./screens/Pairing.tsx"]) assert.match(read(file), /<GreyPress\b/, file);
});
