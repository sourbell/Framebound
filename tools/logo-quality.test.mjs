import assert from "node:assert/strict";
import test from "node:test";
import { inspectLogo, inspectPixels } from "./logo-quality.mjs";

function sample(color, filled = (x) => x % 10 < 3) {
  const bytes = Buffer.alloc(100 * 40 * 4);
  for (let y = 0; y < 40; y++)
    for (let x = 0; x < 100; x++)
      if (filled(x, y)) bytes.set(color, (y * 100 + x) * 4);
  return inspectPixels(bytes, 100, 40);
}

const white = [255, 255, 255, 255];
test("prefers legible white lettering but accepts strong red and gold", () => {
  const red = sample([193, 23, 12, 255]);
  const gold = sample([255, 190, 52, 255]);
  const ivory = sample(white);
  for (const result of [red, gold, ivory]) {
    assert.equal(result.ok, true);
    assert.ok(result.score > 0 && result.score <= 100);
  }
  assert.ok(ivory.score > red.score);
});

test("rejects black, translucent, blank and flattened logos", () => {
  assert.equal(sample([0, 0, 0, 255]).reason, "dark");
  assert.equal(sample([255, 255, 255, 50]).reason, "dark");
  assert.equal(sample([0, 0, 0, 0]).reason, "blank");
  assert.equal(sample(white, () => true).reason, "opaque");
});

test("measures margins and line weight after alpha blending", () => {
  assert.equal(sample(white, (x) => x > 25 && x < 75).reason, "padding");
  assert.equal(sample(white, (_, y) => y < 8).reason, "padding");
  assert.equal(sample(white, (x) => x === 0 || x === 99).reason, "thin");
  assert.ok(sample(white).score > sample(white, (x) => x % 10 === 0).score);
});

test("rejects HTML and truncated samples without invoking a decoder", async () => {
  assert.equal((await inspectLogo(Buffer.from("<html>"))).reason, "decode");
  assert.equal(inspectPixels(Buffer.alloc(4), 2, 1).reason, "decode");
});
