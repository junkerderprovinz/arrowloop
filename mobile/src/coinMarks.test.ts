import assert from "node:assert/strict";
import { test } from "node:test";
import { CRYPTO_COINS } from "../../web/src/lib/donate.ts";
import { coinMarkXml, coinTile } from "./coinMarks.ts";

test("every offered coin has a mark the phone can draw in both schemes", () => {
  for (const c of CRYPTO_COINS) {
    for (const scheme of ["dark", "light"] as const) {
      const xml = coinMarkXml(c.id, scheme);
      assert.ok(xml, `${c.id} has no mark`);
      // react-native-svg draws a colour it cannot resolve as nothing.
      assert.doesNotMatch(xml, /var\(|light-dark\(/, `${c.id} ${scheme}`);
    }
  }
});

test("every offered coin has GlimStone's colours to light its tile in", () => {
  for (const c of CRYPTO_COINS) {
    const tile = coinTile(c.id);
    assert.match(tile?.color ?? "", /^#[0-9a-f]{6}$/i, c.id);
    assert.match(tile?.ink ?? "", /^#[0-9a-f]{6}$/i, c.id);
  }
  assert.deepEqual(coinTile("eth"), { color: "#3c3c3d", ink: "#ffffff" });
});

test("a mark takes the brand colour of its scheme", () => {
  assert.match(coinMarkXml("eth", "light")!, /fill="#3C3C3D"/);
  assert.match(coinMarkXml("eth", "dark")!, /fill="#ffffff"/);
  assert.match(coinMarkXml("btc", "dark")!, /fill="#F7931A"/);
});

test("a chosen mark takes the ink it is given", () => {
  assert.match(coinMarkXml("btc", "dark", "#123456")!, /fill="#123456"/);
  assert.doesNotMatch(coinMarkXml("btc", "dark", "#123456")!, /#F7931A/);
});
