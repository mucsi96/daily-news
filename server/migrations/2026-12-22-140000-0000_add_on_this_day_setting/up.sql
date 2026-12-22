-- Whether the reader's editions have the "On this day" column. On by default,
-- so every reader keeps the paper as it was.
ALTER TABLE readers ADD COLUMN on_this_day boolean NOT NULL DEFAULT true;
