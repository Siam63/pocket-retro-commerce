/* One-time cosmetic colour naming and Lake Blue variant migration.
   Preserves every existing stock quantity, order and SKU identifier. */
import { ensureEditions } from './_editions.js';

const VERSION = 'r36s-colour-names-2026-11-v2';
const COLOURS = [
  ['blue','Sapphire Blue'],
  ['green','Emerald Green'],
  ['white','Frost White'],
  ['purple','Amethyst Purple'],
  ['black','Vanta Black'],
  ['red','Volcanic Red'],
];
export async function ensureEditionsV2(db) {
  await ensureEditions(db);
  const prior = await db.prepare(
    'SELECT version FROM pr_catalog_migrations WHERE version=?'
  ).bind(VERSION).first();
  if (prior) return;
  const updates = [];
  for (const [colour,label] of COLOURS) {
    const ids = colour === 'black' ? ['black','tblack'] : [colour];
    for (const id of ids) {
      updates.push(db.prepare('UPDATE products SET name=? WHERE id=?')
        .bind('R36S Standard Edition · ' + label,id));
    }
    updates.push(db.prepare('UPDATE products SET name=? WHERE id=?')
      .bind('R36S Dual RAM Edition · ' + label,colour+'-dual'));
  }
  updates.push(db.prepare(
    `INSERT OR IGNORE INTO products(id,name,description,price_cents,stock,image,active,sort_order)
     VALUES('lake-blue-dual','R36S Dual RAM Edition · Lake Blue',
            'Dual RAM-chip layout • ArkOS 2.0 • 64GB',6500,0,
            '/images/gallery/lake-blue-in-hand-v2.webp',1,107)`
  ));
  updates.push(db.prepare(
    `UPDATE products SET name='R36S Dual RAM Edition · Lake Blue',price_cents=6500,sort_order=107
     WHERE id='lake-blue-dual'`
  ));
  updates.push(db.prepare(
    'INSERT OR IGNORE INTO pr_catalog_migrations(version,applied_at) VALUES(?,?)'
  ).bind(VERSION,Math.floor(Date.now()/1000)));
  await db.batch(updates);
}
