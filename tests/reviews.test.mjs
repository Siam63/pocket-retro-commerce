import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('every customer review quote appears once', () => {
  const source = readFileSync(new URL('../public/reviews2026.js', import.meta.url), 'utf8');
  const quotes = [...source.matchAll(/quote:(['"])((?:\\.|(?!\1).)*)\1/g)].map(match => match[2]);
  assert.equal(quotes.length, (source.match(/\{name:/g) || []).length);
  assert.equal(new Set(quotes).size, quotes.length);
});
