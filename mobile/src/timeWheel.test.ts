import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { componentText } from "@glimstone/core/componentTexts";
import { wheelValues } from "@glimstone/core/timePicker";
import { middleRow, MINUTE_STEP, rowAt, rowHeight, WHEEL_FADE, WHEEL_ROW, WHEEL_ROWS, WHEEL_WIDTH, wheelTurns } from "./timeWheel.ts";

const css = readFileSync(createRequire(import.meta.url).resolve("@glimstone/core/tokens.css"), "utf8").replace(/\r/g, "");
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const rule = (selector: string) => {
  const at = css.indexOf(`\n  ${selector} {`);
  assert.ok(at >= 0, `${selector} is missing`);
  return css.slice(at, css.indexOf("\n  }", at));
};

test("a wheel has the measures of GlimStone's", () => {
  assert.equal(WHEEL_ROW, Number(/--time-wheel-row: ([\d.]+)rem/.exec(rule(".glim-time-wheels"))![1]) * 16);
  assert.equal(WHEEL_ROWS, Number(/height: calc\((\d) \* var\(--time-wheel-row\)\)/.exec(rule(".glim-time-wheel"))![1]));
  assert.equal(WHEEL_WIDTH, Number(/flex: 0 1 ([\d.]+)rem/.exec(rule(".glim-time-wheel-slot"))![1]) * 16);
  assert.equal(WHEEL_FADE * 100, Number(/transparent, #000 (\d+)%/.exec(rule(".glim-time-wheel"))![1]));
});

test("the minutes turn in steps of five, and a minute set between two steps stays on the wheel", () => {
  assert.deepEqual(wheelValues(1, 30, MINUTE_STEP), [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
  assert.deepEqual(wheelValues(1, 17, MINUTE_STEP).slice(3, 6), [15, 17, 20]);
});

for (const count of [12, 13, 24]) {
  test(`a wheel of ${count} values rests in its middle turn on the value it stopped at`, () => {
    const rows = wheelTurns(count) * count;
    for (const row of [0, 5, count, rows - 1]) {
      const rest = middleRow(row, count);
      assert.equal(rest % count, row % count);
      assert.ok(rest >= 60 && rest < rows - 60, `${rest} of ${rows}`);
      assert.equal(middleRow(rest, count), rest);
    }
  });
}

test("the row nearest the band is the chosen one, also past the wheel's ends", () => {
  assert.equal(rowAt(48 * 70 + 23, 48, 12), 70);
  assert.equal(rowAt(48 * 70 + 25, 48, 12), 71);
  assert.equal(rowAt(-30, 48, 12), 0);
  assert.equal(rowAt(1e6, 48, 12), wheelTurns(12) * 12 - 1);
});

test("a row grows with a large system font and is never lower than a finger's target", () => {
  assert.equal(rowHeight(0.85), WHEEL_ROW);
  assert.equal(rowHeight(1), WHEEL_ROW);
  assert.equal(rowHeight(2), 64);
});

test("the sheet has its words in every language", () => {
  for (const lang of ["en", "de", "ar", "ja"]) {
    const words = componentText(lang).timePicker;
    for (const word of [words.hour, words.minute, words.cancel, words.apply]) assert.ok(word, lang);
  }
});

const sheet = read("./timeSheet.tsx");

test("a new time counts only once Apply is pressed", () => {
  assert.equal(sheet.match(/onApply\(/g)?.length, 1);
  assert.match(sheet, /label=\{words\.apply\}[^>]*onPress=\{apply\}/);
  assert.match(sheet, /label=\{words\.cancel\}[^>]*onPress=\{onClose\}/);
});

test("a screen reader turns a wheel step by step and hears its value", () => {
  assert.match(sheet, /accessibilityRole="adjustable"/);
  assert.match(sheet, /accessibilityValue=\{\{ text: segmentText\(values\[index\]!\) \}\}/);
  assert.match(sheet, /"increment" \? 1 : -1/);
});

test("a wheel jumps to a tapped value while motion is off", () => {
  assert.match(sheet, /animated: moves/);
  assert.match(sheet, /const moves = intensity !== "off"/);
});

test("the time field opens the wheels and not Android's clock", () => {
  const fields = read("./fields.tsx");
  assert.match(fields, /<TimeSheet\b/);
  assert.doesNotMatch(fields, /datetimepicker/);
});
