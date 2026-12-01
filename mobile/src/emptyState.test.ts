import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { NESTED_EMPTY } from "./emptyState.ts";

const css = readFileSync(createRequire(import.meta.url).resolve("@glimstone/core/tokens.css"), "utf8");

/** A length of tokens.css in px, a rem or one of the space steps. */
function px(value: string): number {
  const step = /var\(--space-(\d+)\)/.exec(value);
  const rem = step ? new RegExp(`--space-${step[1]}: ([\\d.]+)rem;`).exec(css)![1]! : /([\d.]+)rem/.exec(value)![1]!;
  return Number(rem) * 16;
}

const compact = css.indexOf(".glim-empty:not(.glim-card) {");

// GlimStone packages before the compact empty state carry no rule to hold the
// phone to.
test("an empty state in a card takes GlimStone's compact block", { skip: compact < 0 && "the installed GlimStone has no compact empty state" }, () => {
  const at = compact;
  const rule = css.slice(at, css.indexOf("}", at));
  assert.equal(NESTED_EMPTY.minHeight, px(/min-height: ([^;]+);/.exec(rule)![1]!));
  assert.equal(NESTED_EMPTY.gap, px(/gap: ([^;]+);/.exec(rule)![1]!));
  assert.equal(NESTED_EMPTY.paddingVertical, px(/padding-block: ([^;]+);/.exec(rule)![1]!));
});

test("the glyph and the title fit the block, so every empty card is as tall as the next", () => {
  const glyph = 20;
  const title = 20;
  assert.ok(glyph + NESTED_EMPTY.gap + title + 2 * NESTED_EMPTY.paddingVertical <= NESTED_EMPTY.minHeight);
});
