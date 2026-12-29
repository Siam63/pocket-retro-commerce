import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

test('the legacy announcement template exposes its original links before the marquee loads', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const bars = [...html.matchAll(/<aside id="pr-announcements"[\s\S]*?<\/aside>/g)];
  assert.equal(bars.length, 1);
  assert.deepEqual([...bars[0][0].matchAll(/class="pr-announcement" href="([^"]+)"/g)].map(match => match[1]),
    ['/contact?inquiry=restock', '#pr-edition-shop', '#shipping']);
  assert.match(html, /<script defer src="\/announcement-marquee\.js\?v=[\w-]+"/);
});
