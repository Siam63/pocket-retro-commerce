CREATE TABLE IF NOT EXISTS restock_subscriptions (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  edition TEXT NOT NULL CHECK (edition IN ('lite','standard','dual')),
  colour TEXT NOT NULL,
  sku TEXT NOT NULL,
  shopify_variant_id TEXT,
  market TEXT NOT NULL CHECK (market IN ('CA','US')),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  consent_at INTEGER NOT NULL,
  consent_version TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('catalogue','shopify')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','notified','unsubscribed')),
  created_at INTEGER NOT NULL,
  last_notification_at INTEGER,
  unsubscribed_at INTEGER,
  unsubscribe_hash TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS restock_active_email_variant
  ON restock_subscriptions(email, sku) WHERE status IN ('active','notified');
CREATE INDEX IF NOT EXISTS restock_subscription_sku ON restock_subscriptions(sku, status, created_at, id);

CREATE TABLE IF NOT EXISTS restock_rate_limits (
  fingerprint TEXT NOT NULL,
  bucket INTEGER NOT NULL,
  hits INTEGER NOT NULL,
  PRIMARY KEY (fingerprint, bucket)
);
CREATE INDEX IF NOT EXISTS restock_rate_bucket ON restock_rate_limits(bucket);

CREATE TABLE IF NOT EXISTS restock_inventory_events (
  id TEXT PRIMARY KEY,
  received_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS restock_outbox (
  subscription_id TEXT PRIMARY KEY REFERENCES restock_subscriptions(id),
  sku TEXT NOT NULL,
  release_key TEXT NOT NULL,
  units INTEGER NOT NULL CHECK (units BETWEEN 1 AND 20),
  status TEXT NOT NULL CHECK (status IN ('queued','sending','sent','failed','cancelled','uncertain')),
  attempts INTEGER NOT NULL DEFAULT 0,
  queued_at INTEGER NOT NULL,
  next_attempt_at INTEGER NOT NULL,
  lease_until INTEGER,
  first_attempt_at INTEGER,
  updated_at INTEGER NOT NULL,
  provider_id TEXT,
  error_code TEXT
);
CREATE INDEX IF NOT EXISTS restock_outbox_due ON restock_outbox(status, next_attempt_at, sku);

CREATE INDEX IF NOT EXISTS restock_outbox_release ON restock_outbox(sku,release_key,status);
