import assert from "node:assert/strict";
import { test } from "node:test";
import { hexText } from "./hexField.ts";

test("a half-typed code stays in the field while it is typed", () => {
  assert.equal(hexText("#1D9", "#fcc419"), "#1D9");
  assert.equal(hexText("", "#fcc419"), "");
});

test("the field shows the colour while nobody types in it", () => {
  assert.equal(hexText(null, "#1d99f3"), "#1D99F3");
});
