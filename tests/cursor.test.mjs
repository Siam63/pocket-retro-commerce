import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { controlState, ease } from "../public/shopify-stage/cursor.js";

const css = readFileSync(new URL("../public/shopify-stage/cursor.css", import.meta.url), "utf8");

test("thumbsticks lean toward the cursor by a limited amount", () => {
  const stick = { kind: "stick", x: 100, y: 100, radius: 60 };
  assert.deepEqual(controlState(stick, { x: 100, y: 100 }), { x: 0, y: 0 });
  const far = controlState(stick, { x: 5000, y: 100 });
  assert.ok(Math.abs(far.x - 15) < 1e-9 && far.y === 0);
});

test("buttons light up only near the cursor", () => {
  const button = { kind: "button", x: 100, y: 100, radius: 30 };
  assert.equal(controlState(button, { x: 110, y: 100 }).near, 1);
  assert.equal(controlState(button, { x: 900, y: 100 }).near, 0);
});

test("motion settles, so the page stops drawing", () => {
  const now = { x: 0 };
  let frames = 0;
  while (ease(now, { x: 1 }, 1 / 60) && frames < 600) frames++;
  assert.equal(now.x, 1);
  assert.ok(frames < 120);
});

test("cursor layers never block clicks", () => {
  for (const name of [".pr-rig-photo", ".pr-hero-dots"]) {
    assert.match(css, new RegExp(name.replace(".", "\\.") + " \\{[^}]*pointer-events: none"));
  }
});
