import assert from "node:assert/strict";
import { test } from "node:test";
import { chosenHue, takerAt } from "./listGroups.ts";

const palette = ["#e11", "#f80", "#fc0", "#3c3", "#1cc", "#18f", "#a5f", "#f5a"];

test("a palette colour takes its place in the palette in use", () => {
  assert.equal(chosenHue("teal", palette), "#1cc");
  assert.equal(chosenHue("magenta", ["#111", "#222"]), "#222");
});

test("a mixed colour is kept as it is, in lower case", () => {
  assert.equal(chosenHue("#ABCDEF", palette), "#abcdef");
});

test("no colour, or one nobody knows, is none", () => {
  assert.equal(chosenHue(undefined, palette), undefined);
  assert.equal(chosenHue("beige", palette), undefined);
  assert.equal(chosenHue("teal", []), undefined);
});

const slots = new Map([
  ["music", { y: 0, height: 100 }],
  ["group:backup", { y: 110, height: 50 }],
  ["photos", { y: 170, height: 100 }],
]);
const ids = ["music", "group:backup", "photos"];
const headings = (_held: string, over: string) => over.startsWith("group:");

test("a job carried over a heading is taken by it", () => {
  assert.equal(takerAt(slots, new Map(), ids, "music", 130, headings), "group:backup");
});

test("a job carried between items, or over one that takes nothing, is taken by none", () => {
  assert.equal(takerAt(slots, new Map(), ids, "music", 165, headings), null);
  assert.equal(takerAt(slots, new Map(), ids, "music", 200, headings), null);
});

test("a heading that slid aside is found where it shows", () => {
  assert.equal(takerAt(slots, new Map([["group:backup", -100]]), ids, "music", 30, headings), "group:backup");
});
