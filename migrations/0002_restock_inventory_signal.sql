ALTER TABLE restock_inventory_events ADD COLUMN inventory_item_id TEXT;
ALTER TABLE restock_inventory_events ADD COLUMN location_id TEXT;
CREATE INDEX restock_inventory_signal_recent ON restock_inventory_events(received_at);
