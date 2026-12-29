import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { editions, money } from "../public/catalogue.js";
import { dress, glassPhoto, lookOrder, shellPhoto } from "../public/shopify-stage/looks.js";
import { offer } from "../public/shopify-stage/offer.js";

const read = name => readFileSync(new URL("../public/shopify-stage/" + name, import.meta.url), "utf8");
const html = read("index.html");

const luminance = rgb => rgb.map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
function hsl(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map(n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); });
}

test("every console colour has its photos and readable text on its background", () => {
  assert.deepEqual([...lookOrder].sort(), [...editions.dual.colours].sort());
  for (const colour of lookOrder) {
    const { src, srcset } = shellPhoto(colour);
    for (const file of [src, glassPhoto(colour).src, ...srcset.split(", ").map(item => item.split(" ")[0])]) {
      assert.match(file, /\?v=\d+$/);
      assert.ok(existsSync("public" + file.split("?")[0]), file);
    }
    const set = {};
    dress({ style: { setProperty: (name, value) => { set[name] = value; } } }, colour);
    const field = luminance([1, 3, 5].map(i => parseInt(set["--f"].slice(i, i + 2), 16) / 255));
    const [h, s, l] = set["--ink"].match(/\d+/g).map(Number);
    assert.ok((field + .05) / (luminance(hsl(h, s / 100, l / 100)) + .05) > 7, colour);
  }
});

test("each page shows only sections that exist, and the homepage leads with buying, then real or fake, then specs", () => {
  const routes = read("pages.js").match(/const routes=(\{.*\});/)[1];
  const pages = Function("return " + routes)();
  const added = ["pr-gallery", "faq-page", "shipping", "contact-page", "about-page"]; // created by scripts
  for (const id of Object.values(pages).flat()) assert.ok(added.includes(id) || html.includes(`id="${id}"`), id);
  const order = pages["/"].map(id => html.indexOf(`id="${id}"`));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.deepEqual(pages["/"].slice(0, 3), ["pr-edition-shop", "why-genuine", "device-specs"]);
});

test("prices and the offer line in the page match the catalogue and the live offer", () => {
  const price = money(editions.dual.price).replace(" CAD", "");
  for (const id of ["pr-ed-price", "pr-real-price", "pr-bar-price"]) assert.match(html, new RegExp(`id="${id}"[^>]*>\\${price}<`));
  assert.ok(html.includes(`${offer.percent}% off with code <code>${offer.code}</code>`));
  assert.equal(Date.parse(html.match(/Date\.parse\('([^']+)'\)/)[1]), offer.endsAt);
});

test("nothing scrolls sideways and the focus ring is never removed", () => {
  const css = read("redesign.css");
  assert.doesNotMatch(css, /overflow-x:\s*(auto|scroll)/);
  assert.doesNotMatch(css, /outline:\s*(none|0)/);
  assert.match(css, /:focus-visible \{ outline: 3px solid/);
});
