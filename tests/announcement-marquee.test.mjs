import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

test('both announcement templates expose their original links before the shared marquee loads', () => {
  const cases = [
    ['index.html', ['/contact?inquiry=restock', '#pr-edition-shop', '#shipping']],
    ['shopify-stage/index.html', ['#pr-edition-shop', '#pr-gallery', '/playmats', '#shipping', '#shipping']],
  ];
  for (const [page, expected] of cases) {
    const html = readFileSync(new URL('../public/' + page, import.meta.url), 'utf8');
    const bars = [...html.matchAll(/<aside id="pr-announcements"[\s\S]*?<\/aside>/g)];
    assert.equal(bars.length, 1);
    assert.deepEqual([...bars[0][0].matchAll(/class="pr-announcement" href="([^"]+)"/g)].map(match => match[1]), expected);
    assert.match(html, /<script defer src="\/announcement-marquee\.js\?v=\d+"/);
  }
});
