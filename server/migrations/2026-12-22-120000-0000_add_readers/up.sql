-- Each signed-in reader gets their own editions. A reader is keyed by the
-- access token's sub.
CREATE TABLE readers (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- The token's sub. NULL only for the one reader that holds the editions
    -- printed before readers existed, until a manager claims it.
    subject text UNIQUE,
    last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX readers_one_unclaimed_idx ON readers ((subject IS NULL)) WHERE subject IS NULL;

INSERT INTO readers (subject) SELECT NULL WHERE EXISTS (SELECT 1 FROM editions);

ALTER TABLE editions ADD COLUMN reader_id bigint REFERENCES readers (id) ON DELETE CASCADE;
UPDATE editions SET reader_id = (SELECT id FROM readers WHERE subject IS NULL);
ALTER TABLE editions
    ALTER COLUMN reader_id SET NOT NULL,
    DROP CONSTRAINT editions_date_key,
    DROP CONSTRAINT editions_number_key,
    ADD UNIQUE (reader_id, date),
    ADD UNIQUE (reader_id, number);
