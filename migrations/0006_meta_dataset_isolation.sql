-- Existing records have no verified destination. Retain them for audit and
-- never retry them onto a newly configured dataset.
ALTER TABLE meta_events ADD COLUMN destination_pixel TEXT;
CREATE INDEX IF NOT EXISTS meta_events_destination ON meta_events(destination_pixel,test,state,next_attempt);
