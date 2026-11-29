/* One-time Lake Blue image update. Never changes price, stock or existing orders. */
import { ensureEditionsV2 } from './_editions_v2.js';

const VERSION = 'r36s-lake-blue-photo-2026-11-v3';
const IMAGE = '/images/r36s-lake-blue-64gb.png';

export async function ensureEditionsV3(db) {
  await ensureEditionsV2(db);
  const exists = await db.prepare(
    'SELECT version FROM pr_catalog_migrations WHERE version=?'
  ).bind(VERSION).first();
  if (exists) return;
  await db.batch([
    db.prepare('UPDATE products SET image=? WHERE id=?').bind(IMAGE, 'lake-blue-dual'),
    db.prepare('INSERT OR IGNORE INTO pr_catalog_migrations(version,applied_at) VALUES(?,?)')
      .bind(VERSION, Math.floor(Date.now()/1000)),
  ]);
}
