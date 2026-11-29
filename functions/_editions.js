/**
 * One-time Pocket Retro edition catalogue upgrade.
 * Original console stock levels and historical orders are never replaced.
 * New dual-chip SKUs start at stock 0, awaiting confirmed receipt of stock.
 */
const VERSION = 'r36s-editions-2026-11-v1';
export const EDITIONS = [
  ['blue','Transparent Blue',5500,6500,1],
  ['green','Transparent Green',5500,6500,2],
  ['white','Solid White',5500,6500,3],
  ['purple','Transparent Purple',6000,7000,4],
  ['black','Transparent Black',6000,7000,5],
  ['red','Transparent Red',6500,7500,6],
];

export async function ensureEditions(db) {
  if (!db) throw new Error('Database not configured');
  await db.prepare(
    'CREATE TABLE IF NOT EXISTS pr_catalog_migrations (version TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)'
  ).run();
  const applied = await db.prepare(
    'SELECT version FROM pr_catalog_migrations WHERE version=?'
  ).bind(VERSION).first();
  if (applied) return;

  const work = [];
  for (const [colour, label, standard, dual, position] of EDITIONS) {
    const image = colour === 'white'
      ? '/images/r36s-solid-white.png'
      : '/images/r36s-transparent-' + colour + '.png';
    const standardName = 'R36S Standard Edition · ' + label;
    const standardDescription = 'Single RAM-chip layout • 64GB • 15,000+ games';
    const dualName = 'R36S Dual RAM Edition · ' + label;
    const dualDescription = 'Dual RAM-chip layout • ArkOS 2.0 • 64GB';

    if (colour === 'black') {
      // Some older inventories have black as 'tblack'. Avoid a second stock record.
      work.push(db.prepare(
        "INSERT INTO products(id,name,description,price_cents,stock,image,active,sort_order) SELECT ?,?,?,?,0,?,1,? WHERE NOT EXISTS (SELECT 1 FROM products WHERE id IN ('black','tblack'))"
      ).bind('black', standardName, standardDescription, standard, image, position));
      work.push(db.prepare(
        "UPDATE products SET name=?,description=?,price_cents=?,sort_order=? WHERE id IN ('black','tblack')"
      ).bind(standardName, standardDescription, standard, position));
    } else {
      work.push(db.prepare(
        'INSERT OR IGNORE INTO products(id,name,description,price_cents,stock,image,active,sort_order) VALUES (?,?,?,?,0,?,1,?)'
      ).bind(colour, standardName, standardDescription, standard, image, position));
      work.push(db.prepare(
        'UPDATE products SET name=?,description=?,price_cents=?,sort_order=? WHERE id=?'
      ).bind(standardName, standardDescription, standard, position, colour));
    }
    work.push(db.prepare(
      'INSERT OR IGNORE INTO products(id,name,description,price_cents,stock,image,active,sort_order) VALUES (?,?,?,?,0,?,1,?)'
    ).bind(colour + '-dual', dualName, dualDescription, dual, image, 100 + position));
    work.push(db.prepare(
      'UPDATE products SET name=?,description=?,price_cents=?,sort_order=? WHERE id=?'
    ).bind(dualName, dualDescription, dual, 100 + position, colour + '-dual'));
  }
  // Applied marker, catalogue upserts and pricing updates are one D1 transaction.
  work.push(db.prepare(
    'INSERT OR IGNORE INTO pr_catalog_migrations(version,applied_at) VALUES (?,?)'
  ).bind(VERSION, Math.floor(Date.now() / 1000)));
  await db.batch(work);
}
