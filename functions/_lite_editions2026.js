/**
 * Pocket Retro D1: three Lite Edition models, matching the public catalogue.
 * Add only missing rows. Do not overwrite an existing row's stock, price,
 * name, image, active state, historical orders, or manual pricing.
 * New products start SOLD OUT until physical stock is confirmed in admin.
 */
const VERSION = 'pr-lite-editions-black-purple-white-2026-12-v1';
const LITE = Object.freeze([
  ['black-lite',  'R36S Lite Edition · Vanta Black',     '/images/r36s-transparent-black.png', 210],
  ['purple-lite', 'R36S Lite Edition · Amethyst Purple', '/images/r36s-transparent-purple.png', 211],
  ['white-lite',  'R36S Lite Edition · Frost White',     '/images/r36s-solid-white.png',       212]
]);

export async function ensureLiteEditions2026(db) {
  const done = await db.prepare('SELECT version FROM pr_store_migrations WHERE version=?')
    .bind(VERSION).first();
  if (done) return;
  const description = 'Lite Edition · Single RAM-chip layout · 3.5-inch display · preconfigured retro gaming';
  const updates = LITE.map(([id, name, image, sortOrder]) =>
    db.prepare(`INSERT OR IGNORE INTO products
      (id,name,description,price_cents,stock,image,active,sort_order)
      VALUES(?,?,?,5000,0,?,1,?)`)
      .bind(id,name,description,image,sortOrder));
  updates.push(db.prepare('INSERT OR IGNORE INTO pr_store_migrations(version,applied_at) VALUES(?,?)')
    .bind(VERSION,Math.floor(Date.now()/1000)));
  await db.batch(updates);
}
