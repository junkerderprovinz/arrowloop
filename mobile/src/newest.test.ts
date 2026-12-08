import assert from "node:assert/strict";
import { test } from "node:test";
import { newestRead } from "./newest.ts";

test("an answer that comes back after a newer read was asked is not shown", () => {
  const ask = newestRead();
  const first = ask();
  const second = ask();
  assert.equal(first(), false);
  assert.equal(second(), true);
});

test("the newest read stays current until another is asked", () => {
  const ask = newestRead();
  const only = ask();
  assert.equal(only(), true);
  assert.equal(only(), true);
  ask();
  assert.equal(only(), false);
});

test("each screen counts its own reads", () => {
  const jobs = newestRead();
  const log = newestRead();
  const read = jobs();
  log();
  assert.equal(read(), true);
});
