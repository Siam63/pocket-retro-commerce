import { expect } from '@playwright/test';

export const cents = text => Math.round(Number(text.replace(/[^0-9.]/g, '')) * 100);

// Skip the seasonal popup, which would cover the page part way through a test.
export async function visit(page, path) {
  await page.addInitScript(() => { try { localStorage.setItem('pr-offer-newyear10', 'dismissed'); } catch {} });
  await page.goto(path);
}

export const lines = page => page.locator('#pr-drawer-items article');
export const count = page => page.locator('#pr-cart-count');
export const total = page => page.locator('#pr-cart-drawer .pr-total-line strong');

export async function openCart(page) {
  await page.locator('#pr-cart-open').click();
  await expect(page.locator('#pr-cart-drawer')).toBeVisible();
}

export async function expectTotal(page, expected) {
  await expect.poll(async () => cents(await total(page).innerText())).toBe(expected);
  await expect(page.locator('#pr-cart-drawer .pr-shipping-line strong')).toHaveText('FREE');
}

export async function addBundle(page) {
  await visit(page, '/gaming-bundles');
  const add = page.locator('[data-two-add]');
  await expect(add).toBeEnabled();
  const price = cents(await page.locator('[data-two-price]').innerText());
  await add.click();
  await expect(count(page)).toHaveText('2');
  return price;
}
