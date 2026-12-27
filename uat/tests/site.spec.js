import { expect, test } from '@playwright/test';
import { cents, visit } from './store.js';

const paths = ['/', '/consoles', '/gaming-bundles', '/accessories', '/gallery', '/reviews', '/faq', '/shipping-returns', '/contact', '/about'];
const origin = 'https://shoppocketretro.com';

test('every page loads cleanly with its own search metadata', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = [];
  page.on('pageerror', error => errors.push(page.url() + ' ' + error.message));
  const titles = new Set();
  const descriptions = new Set();
  for (const path of paths) {
    const response = await page.goto(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()['x-robots-tag'] || '', path).not.toMatch(/noindex/);
    const meta = await page.evaluate(() => ({
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.content || '',
      canonical: document.querySelector('link[rel="canonical"]')?.href,
      robots: document.querySelector('meta[name="robots"]')?.content || '',
      headings: document.querySelectorAll('h1').length,
    }));
    expect(meta.title.length, path).toBeGreaterThan(10);
    expect(meta.description.length, path).toBeGreaterThan(40);
    expect(meta.description.length, path).toBeLessThan(170);
    expect(meta.canonical, path).toBe(origin + path);
    expect(meta.robots, path).not.toMatch(/noindex/);
    expect(meta.headings, path).toBeGreaterThan(0);
    titles.add(meta.title);
    descriptions.add(meta.description);
  }
  expect(titles.size).toBe(paths.length);
  expect(descriptions.size).toBe(paths.length);
  expect(errors).toEqual([]);
});

test('search engines can crawl the pages and read live product data', async ({ page, request }) => {
  const robots = await (await request.get('/robots.txt')).text();
  for (const rule of ['Allow: /api/products', 'Allow: /shopify-stage/*.js', 'Allow: /shopify-stage/*.css', 'Sitemap: ' + origin + '/sitemap.xml'])
    expect(robots).toContain(rule);
  const sitemap = await (await request.get('/sitemap.xml')).text();
  for (const path of paths) expect(sitemap).toContain('<loc>' + origin + path + '</loc>');
  await visit(page, '/consoles');
  const schema = page.locator('#pr-original-schema');
  await expect(schema).toHaveCount(1);
  const product = JSON.parse(await schema.textContent());
  expect(product.offers.length).toBeGreaterThan(0);
  expect(cents(product.offers[0].price)).toBe(cents(await page.locator('#pr-ed-price').innerText()));
  expect(product.offers[0].shippingDetails.shippingRate.value).toBe('0.00');
});

test('images on the main pages load', async ({ page }) => {
  for (const path of ['/', '/gaming-bundles', '/accessories']) {
    const broken = [];
    page.removeAllListeners('response');
    page.on('response', response => {
      if (response.request().resourceType() === 'image' && response.status() >= 400) broken.push(response.url());
    });
    await visit(page, path);
    await page.waitForTimeout(3000);
    expect(broken, path).toEqual([]);
  }
});

test('the store responds quickly', async ({ page, request }, info) => {
  const median = async path => {
    const times = [];
    for (let i = 0; i < 7; i++) {
      const start = performance.now();
      expect((await request.get(path)).status(), path).toBe(200);
      times.push(performance.now() - start);
    }
    return Math.round(times.sort((a, b) => a - b)[3]);
  };
  const products = await median('/api/products');
  const cart = await median('/api/cart');
  await page.addInitScript(() => {
    window.__lcp = 0;
    window.__cls = 0;
    new PerformanceObserver(list => { for (const entry of list.getEntries()) window.__lcp = entry.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver(list => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__cls += entry.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  const start = Date.now();
  await visit(page, '/consoles');
  await expect(page.locator('#pr-ed-add')).toBeEnabled();
  const ready = Date.now() - start;
  await visit(page, '/');
  await page.waitForTimeout(3000);
  const { lcp, cls } = await page.evaluate(() => ({ lcp: Math.round(window.__lcp), cls: Number(window.__cls.toFixed(3)) }));
  const summary = `products ${products} ms, cart ${cart} ms, ready to buy ${ready} ms, LCP ${lcp} ms, CLS ${cls}`;
  console.log('LATENCY ' + summary);
  info.annotations.push({ type: 'latency', description: summary });
  expect.soft(products, 'median /api/products').toBeLessThan(400);
  expect.soft(cart, 'median /api/cart').toBeLessThan(400);
  expect.soft(ready, 'time until a console can be bought').toBeLessThan(4000);
  expect.soft(lcp, 'largest contentful paint').toBeLessThan(2500);
  expect.soft(cls, 'layout shift').toBeLessThan(0.1);
});
