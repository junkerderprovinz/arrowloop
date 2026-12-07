import assert from "node:assert/strict";
import { test } from "node:test";
import { whileInFront, type Front } from "./inFront.ts";

/** A stream that counts how often it was opened and closed. */
function counted() {
  const seen = { opened: 0, closed: 0 };
  const stream = (_onEvent: (e: string) => void, onOpen: () => void) => {
    seen.opened++;
    onOpen();
    return () => {
      seen.closed++;
    };
  };
  return { stream, seen };
}

/** An app whose place in front a test moves by hand. */
function app(active: boolean) {
  let changed = (_active: boolean) => {};
  const front: Front = {
    active: () => active,
    watch: (on) => {
      changed = on;
      return () => {
        changed = () => {};
      };
    },
  };
  return { front, move: (to: boolean) => changed(to) };
}

test("the stream closes while the app is away, so no screen draws without frames to show it", () => {
  const { stream, seen } = counted();
  const { front, move } = app(true);
  whileInFront(stream, front)(() => {}, () => {});
  assert.deepEqual(seen, { opened: 1, closed: 0 });
  move(false);
  assert.deepEqual(seen, { opened: 1, closed: 1 });
});

test("the stream opens again when the app comes back, and the screens read what they missed", () => {
  const { stream, seen } = counted();
  const { front, move } = app(true);
  let reads = 0;
  whileInFront(stream, front)(() => {}, () => reads++);
  move(false);
  move(true);
  assert.equal(seen.opened, 2);
  assert.equal(reads, 2);
});

test("an app started away from the front opens the stream only once it comes forward", () => {
  const { stream, seen } = counted();
  const { front, move } = app(false);
  whileInFront(stream, front)(() => {}, () => {});
  assert.equal(seen.opened, 0);
  move(true);
  assert.equal(seen.opened, 1);
});

test("stopping closes the stream and hears no more changes", () => {
  const { stream, seen } = counted();
  const { front, move } = app(true);
  const stop = whileInFront(stream, front)(() => {}, () => {});
  stop();
  move(false);
  move(true);
  assert.deepEqual(seen, { opened: 1, closed: 1 });
});
