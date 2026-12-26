import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
const list = read("./choiceRow.tsx");

test("a list with a glyph on one entry keeps the room for it on every entry, so the names line up", () => {
  assert.match(list, /const marked = labels !== "text" && options\.some\(\(o\) => o\.glyph\);/);
  assert.match(list, /\{marked \? <View style=\{styles\.optionGlyph\}>\{o\.glyph \? <Glyph name=\{o\.glyph\}/);
});

test("a closed list on a group stands out from the group's ground", () => {
  assert.match(list, /const ground = \{ backgroundColor: useContext\(OnWell\) \? p\.surface3 : p\.surface2 \};/);
});
