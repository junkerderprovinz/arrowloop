import assert from "node:assert/strict";
import { test } from "node:test";
import { stillGoing } from "./stillGoing.ts";

test("a run still going keeps the counts heard before the app went away", () => {
  const heard = { Photos: { done: 3, total: 10 } };
  assert.deepEqual(stillGoing(heard, ["Photos"]), { Photos: { done: 3, total: 10 } });
});

test("a run that ended while the app was away loses its counts", () => {
  const heard = { Photos: { done: 3, total: 10 }, Music: { done: 9, total: 9 } };
  assert.deepEqual(stillGoing(heard, ["Photos"]), { Photos: { done: 3, total: 10 } });
});

test("nothing running leaves nothing heard", () => {
  assert.deepEqual(stillGoing({ Photos: { done: 1, total: 2 } }, []), {});
});
