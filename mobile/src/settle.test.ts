import assert from "node:assert/strict";
import { test } from "node:test";
import { settler } from "./settle.ts";

/** A settler whose clock a test moves by hand, and what it wrote. */
function fake() {
  const written: string[] = [];
  let now = 0;
  let later: { at: number; run: () => void }[] = [];
  const typed = settler<string>(
    700,
    (value) => written.push(value),
    (ms, run) => {
      const entry = { at: now + ms, run };
      later.push(entry);
      return () => {
        later = later.filter((l) => l !== entry);
      };
    },
  );
  const tick = (ms: number) => {
    now += ms;
    const due = later.filter((l) => l.at <= now);
    later = later.filter((l) => l.at > now);
    for (const l of due) l.run();
  };
  return { typed, written, tick };
}

test("a typed value is written once the typing settles", () => {
  const { typed, written, tick } = fake();
  typed.later("/sdcard/Docu");
  tick(300);
  typed.later("/sdcard/Documents");
  tick(699);
  assert.deepEqual(written, []);
  tick(1);
  assert.deepEqual(written, ["/sdcard/Documents"]);
});

test("leaving the screen writes the value still waiting, and only once", () => {
  const { typed, written, tick } = fake();
  typed.later("/sdcard/Documents");
  assert.equal(typed.waiting(), true);
  typed.flush();
  tick(1000);
  assert.deepEqual(written, ["/sdcard/Documents"]);
  assert.equal(typed.waiting(), false);
});

test("leaving the screen with nothing waiting writes nothing", () => {
  const { typed, written } = fake();
  typed.flush();
  assert.deepEqual(written, []);
});

test("a switch written at once replaces the typed value still waiting", () => {
  const { typed, written, tick } = fake();
  typed.later("typed");
  typed.now("switched");
  tick(1000);
  typed.flush();
  assert.deepEqual(written, ["switched"]);
});

test("a dropped value is never written", () => {
  const { typed, written, tick } = fake();
  typed.later("typed");
  typed.drop();
  tick(1000);
  typed.flush();
  assert.deepEqual(written, []);
});
