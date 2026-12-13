const version = 'pr-retire-lite-editions-2026-12-v1';

export async function retireLiteEditions2026(db) {
  const applied = await db.prepare('SELECT version FROM pr_store_migrations WHERE version=?').bind(version).first();
  if (applied) return;
  // Retain IDs and inventory for historical orders and restock records.
  await db.batch([
    db.prepare("UPDATE products SET active=0 WHERE active<>0 AND lower(id) GLOB '*-lite'"),
    db.prepare('INSERT OR IGNORE INTO pr_store_migrations(version,applied_at) VALUES(?,?)')
      .bind(version, Math.floor(Date.now() / 1000)),
  ]);
}
