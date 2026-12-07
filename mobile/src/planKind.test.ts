import assert from "node:assert/strict";
import { test } from "node:test";
import { kindKey } from "./planKind.ts";

test("a file a move job sends over is listed as moved", () => {
  assert.equal(kindKey("relocate"), "kind.move");
});

test("each kind of change the engine plans has its own heading", () => {
  assert.equal(kindKey("copy"), "kind.copy");
  assert.equal(kindKey("move"), "kind.move");
  assert.equal(kindKey("delete"), "kind.delete");
  assert.equal(kindKey("mkdir"), "kind.mkdir");
  assert.equal(kindKey("rmdir"), "kind.rmdir");
  assert.equal(kindKey("conflict"), "kind.conflict");
});
