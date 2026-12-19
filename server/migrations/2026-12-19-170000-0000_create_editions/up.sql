-- Tables live in the daily_news schema, which the connection's search_path selects.

-- One edition per day. It gets its number when it is published, and only an
-- edition still being made has no finish time.
CREATE TABLE editions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    date date NOT NULL UNIQUE,
    status text NOT NULL CHECK (status IN ('generating', 'published', 'failed')),
    number integer UNIQUE CHECK (number > 0),
    started_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    CHECK ((status = 'published') = (number IS NOT NULL)),
    CHECK ((status = 'generating') = (finished_at IS NULL))
);

-- A section's stories in their order. Only stories from the past have a year,
-- and the lead is one regional story.
CREATE TABLE stories (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    edition_id bigint NOT NULL REFERENCES editions (id) ON DELETE CASCADE,
    section text NOT NULL CHECK (section IN (
        'birmensdorf', 'zurich', 'switzerland', 'europe', 'hungary', 'ukraine', 'on_this_day'
    )),
    position integer NOT NULL CHECK (position >= 0),
    is_lead boolean NOT NULL DEFAULT false,
    rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
    year integer,
    headline text NOT NULL CHECK (headline <> ''),
    deck text,
    paragraphs text[] NOT NULL CHECK (cardinality(paragraphs) > 0),
    UNIQUE (edition_id, section, position),
    CHECK ((section = 'on_this_day') = (year IS NOT NULL)),
    CHECK (NOT (is_lead AND section = 'on_this_day'))
);

CREATE UNIQUE INDEX stories_one_lead_per_edition_idx ON stories (edition_id) WHERE is_lead;

-- Looked up by url to drop a story whose source an earlier edition already used.
CREATE TABLE story_sources (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    story_id bigint NOT NULL REFERENCES stories (id) ON DELETE CASCADE,
    position integer NOT NULL CHECK (position >= 0),
    publication text NOT NULL,
    title text NOT NULL,
    url text NOT NULL,
    published_on date,
    UNIQUE (story_id, position)
);

CREATE INDEX story_sources_url_idx ON story_sources (url);
