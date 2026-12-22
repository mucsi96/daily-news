-- The topics the reader prefers and the ones they exclude, by topic key. None
-- by default, so every reader keeps the paper as it was. The server checks the
-- keys; the table only keeps a topic from being both.
ALTER TABLE readers
    ADD COLUMN preferred_topics text[] NOT NULL DEFAULT '{}',
    ADD COLUMN excluded_topics text[] NOT NULL DEFAULT '{}',
    ADD CHECK (NOT (preferred_topics && excluded_topics));
