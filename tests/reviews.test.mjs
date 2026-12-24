import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('every customer review quote appears once', () => {
  const source = readFileSync(new URL('../public/reviews2026.js', import.meta.url), 'utf8');
  const quotes = [...source.matchAll(/quote:(['"])((?:\\.|(?!\1).)*)\1/g)].map(match => match[2]);
  assert.equal(quotes.length, (source.match(/\{name:/g) || []).length);
  assert.equal(new Set(quotes).size, quotes.length);
});

test('reviews do not promise built-in games', () => {
  for (const path of ['reviews2026.js', 'index.html', 'shopify-stage/index.html']) {
    const source = readFileSync(new URL('../public/' + path, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /pok[eé]mon|mario|god of war|\d+(,000|000| thousand) games|many games/i, path);
  }
});
