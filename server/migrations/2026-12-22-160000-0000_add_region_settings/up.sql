-- The regions researched for the reader's editions, by section key. Every
-- region by default, so every reader keeps the paper as it was. The server
-- checks the keys; the table only keeps at least one.
ALTER TABLE readers ADD COLUMN regions text[] NOT NULL
    DEFAULT '{birmensdorf,zurich,switzerland,europe,world,hungary,ukraine}'
    CHECK (cardinality(regions) > 0);
