import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SRC = dirname(fileURLToPath(import.meta.url));
const plan = readFileSync(join(SRC, "screens", "Plan.tsx"), "utf8");

const between = (text: string, from: string, to: string) => {
  const start = text.indexOf(from);
  assert.ok(start >= 0, `missing ${from}`);
  const end = text.indexOf(to, start);
  assert.ok(end > start, `missing ${to}`);
  return text.slice(start, end);
};

test("the buttons for the whole plan stand in a bar of their own under the rows", () => {
  const screen = between(plan, "export function Plan()", "\nfunction PlanRow(");
  const end = screen.indexOf("styles.bar");
  const bar = screen.slice(end);
  assert.match(bar, /labelKey="preview\.allLeft"/);
  assert.match(bar, /labelKey="preview\.allRight"/);
  assert.match(bar, /labelKey="jobs\.runNow"/);
  const list = screen.slice(screen.indexOf("<MovingList"), end);
  assert.match(list, /ListFooterComponent/);
  assert.doesNotMatch(list, /jobs\.runNow|preview\.all/);
});

test("the preview's rows stand in one table with no heading card and no group per kind", () => {
  const table = between(plan, "<MovingList", "\nfunction PlanRow(");
  assert.doesNotMatch(table, /preview\.for|kindKey/);
  assert.match(table, /<ListTop /);
  assert.match(table, /<ListHead/);
});

test("a preview row puts each side's word in its own column with the arrow between, then the file", () => {
  const row = between(plan, "function PlanRow(", "\nconst styles");
  const left = row.indexOf('<Lane lanes={row.lanes} side="left"');
  const way = row.indexOf("styles.way");
  const right = row.indexOf('<Lane lanes={row.lanes} side="right"');
  const file = row.indexOf("styles.file");
  assert.ok(left > 0 && left < way && way < right && right < file);
  assert.match(row, /onPress=\{onStep\}/);
});

test("the table's heads name the two sides around the arrow instead of a state", () => {
  const table = between(plan, "<MovingList", "\nfunction PlanRow(");
  assert.doesNotMatch(table, /list\.head\.state/);
  const heads = between(table, "heads={[", "]}");
  const left = heads.indexOf("label: leftName");
  const right = heads.indexOf("label: rightName");
  const file = heads.indexOf('t("list.head.file")');
  assert.ok(left > 0 && left < right && right < file);
});
test("an arrow that cannot be turned and a conflict's sign stand in the same tile as the arrows that can", () => {
  const row = between(plan, "function PlanRow(", "\nconst styles");
  const still = row.slice(row.indexOf(") : ("));
  assert.match(still, /<GlyphTile\b/);
  assert.doesNotMatch(still, /<Glyph\b/);
});

test("each side's column says what happened there, and what the run does stands once under the file", () => {
  const lane = between(plan, "function Lane(", "\nconst styles");
  assert.match(lane, /markKey\[/);
  assert.doesNotMatch(lane, /due/i);
  const row = between(plan, "function PlanRow(", "\n/**");
  assert.ok(row.indexOf("{quiet.map(") < row.indexOf("styles.due"));
  assert.equal(row.split("styles.due").length, 2);
});

test("every mark is a badge", () => {
  const lane = between(plan, "function Lane(", "\nconst styles");
  assert.match(lane, /<Badge\b/);
  assert.doesNotMatch(lane, /<Text\b/);
});

test("a file left out of the run shows the arrow both ways, struck through", () => {
  const row = between(plan, "function PlanRow(", "\n/**");
  assert.match(row, /row\.out \? \(ink\) => <Glyph name="IconNotSynced"/);
});

test("a conflict's two sides share a row and keeping both stands below them", () => {
  const frame = between(plan, "function ConflictFrame(", "\n/**");
  const at = (value: string) => frame.indexOf(`answer("${value}"`);
  assert.ok(at("left") > 0 && at("left") < at("right") && at("right") < at("both"));
  const pair = frame.slice(frame.indexOf("styles.choices"), at("both"));
  assert.ok(pair.includes('answer("right"') && pair.includes("</View>"));
});

test("each answer to a conflict is a button of its own, and the one in force is said as selected", () => {
  const frame = between(plan, "function ConflictFrame(", "\n/**");
  assert.doesNotMatch(frame, /<Choice/);
  assert.match(frame, /<Button/);
  assert.match(frame, /selected=\{keep === value\}/);
  assert.match(frame, /inWell/);
  const button = between(readFileSync(join(SRC, "ui.tsx"), "utf8"), "export function Button(", "\n/**\n * What GlimStone's confirm button does");
  assert.match(button, /accessibilityState=\{\{ selected, disabled: off \}\}/);
});

test("the tile is drawn like a glyph-only button, without being one", () => {
  const ui = readFileSync(join(SRC, "ui.tsx"), "utf8");
  const tile = between(ui, "export function GlyphTile(", "\n}\n");
  assert.match(tile, /buttonBox\(\{ glyphAlone: true \}\)/);
  assert.match(tile, /corners\.pill/);
  assert.doesNotMatch(tile, /Press|onPress/);
});
