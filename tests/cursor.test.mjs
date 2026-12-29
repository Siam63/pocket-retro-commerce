import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ease, lean } from "../public/shopify-stage/cursor.js";

test("the console turns toward the cursor by a limited amount", () => {
  const box = { left: 100, top: 100, width: 200, height: 400 };
  const view = { width: 1000, height: 800 };
  assert.deepEqual(lean(box, { x: 200, y: 300 }, view), { x: 0, y: 0 });
  assert.deepEqual(lean(box, { x: 9000, y: -9000 }, view), { x: 1, y: -1 });
});

test("motion settles, so the page stops drawing", () => {
  const now = { x: 0 };
  let frames = 0;
  while (ease(now, { x: 1 }, 1 / 60) && frames < 600) frames++;
  assert.equal(now.x, 1);
  assert.ok(frames < 120);
});

test("the cursor's light never blocks clicks", () => {
  const css = readFileSync(new URL("../public/shopify-stage/cursor.css", import.meta.url), "utf8");
  assert.match(css, /\.pr-direct-card::after \{[^}]*pointer-events: none/);
});
