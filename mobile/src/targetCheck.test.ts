import assert from "node:assert/strict";
import { test } from "node:test";
import { checkWord, relayOnlyWhy } from "../../web/src/lib/targetCheck.ts";

test("a target behind a VPN that is off reads as going through it, not as unreachable", () => {
  assert.equal(checkWord({ ok: false, unchecked: true }), "targets.throughVpn");
});

test("a check that answered says connected or not connected", () => {
  assert.equal(checkWord({ ok: true }), "targets.checkOk");
  assert.equal(checkWord({ ok: false }), "targets.checkFailed");
});

test("a paired device whose files find no route reads as reachable only through the relay", () => {
  assert.equal(checkWord({ ok: true, relayOnly: "limit" }), "targets.relayOnly");
  assert.equal(checkWord({ ok: true, relayOnly: "noRoute" }), "targets.relayOnly");
});

test("the reason a paired device is only on the relay names the daily limit or the missing route", () => {
  assert.equal(relayOnlyWhy({ ok: true, relayOnly: "limit" }), "targets.relayOnlyLimit");
  assert.equal(relayOnlyWhy({ ok: true, relayOnly: "noRoute" }), "targets.relayOnlyNoRoute");
  assert.equal(relayOnlyWhy({ ok: true }), undefined);
});
