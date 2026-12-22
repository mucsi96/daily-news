// Node only: direct access to the test pod's PostgreSQL, for arranging and
// resetting state.
import pg from "pg";
import { resetIdentity } from "./auth.ts";
import { resetOpenAi } from "./openai.ts";
import { pod } from "./pod.ts";
import { type Region, type Section, regions as allRegions, sectionKeys } from "./sections.ts";

const pool = new pg.Pool({
  host: "localhost",
  port: pod.dbPort,
  database: "test",
  user: "postgres",
  password: "postgres",
});

/** Empties every app table, keeping Diesel's migration table, and resets the mocks. */
export async function resetState(): Promise<void> {
  await resetIdentity();
  await resetOpenAi();
  const { rows } = await pool.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'daily_news' AND table_name <> '__diesel_schema_migrations'`,
  );
  if (rows.length > 0) {
    const tables = rows.map(({ table_name }) => `daily_news."${table_name}"`).join(", ");
    await pool.query(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
  }
}

export type { Section };

export type SourceFixture = {
  publication: string;
  title: string;
  url: string;
  /** YYYY-MM-DD */
  publishedOn?: string;
};

export type StoryFixture = {
  section: Section;
  headline: string;
  deck?: string;
  /** Defaults to one short paragraph. */
  paragraphs?: string[];
  /** Required for "On this day" stories, and only for them. */
  year?: number;
  /** The edition's one lead story, a regional one. */
  lead?: boolean;
  /** The model's 1-5 rating. Defaults to 3. */
  rating?: number;
  sources?: SourceFixture[];
};

/** A reader, as `createReader` returns it. */
export type Reader = { id: string };

/**
 * Inserts a reader. `subject` is the token's `sub`: `owner` or `reader`, the
 * mock's users, or null for the reader holding the editions printed before
 * readers existed. Settings not given keep their defaults.
 */
export async function createReader({
  subject,
  regions = allRegions,
  preferredTopics = [],
  excludedTopics = [],
  onThisDay = true,
}: {
  subject: string | null;
  regions?: Region[];
  /** Topic keys, such as "sports". */
  preferredTopics?: string[];
  /** Topic keys, such as "construction". */
  excludedTopics?: string[];
  onThisDay?: boolean;
}): Promise<Reader> {
  const {
    rows: [reader],
  } = await pool.query<Reader>(
    `INSERT INTO daily_news.readers (subject, regions, preferred_topics, excluded_topics, on_this_day)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [subject, regions.map((region) => sectionKeys[region]), preferredTopics, excludedTopics, onThisDay],
  );
  return reader;
}

/** The owner's reader, created on first use. */
async function owner(): Promise<Reader> {
  const { rows } = await pool.query<Reader>("SELECT id FROM daily_news.readers WHERE subject = 'owner'");
  return rows[0] ?? createReader({ subject: "owner" });
}

export type EditionFixture = {
  /** YYYY-MM-DD */
  date: string;
  /** Whose edition it is. Defaults to the owner. */
  reader?: Reader;
  /** Defaults to "published". */
  status?: "generating" | "published" | "failed";
  stories?: StoryFixture[];
};

/**
 * Inserts an edition with its stories and sources, as a finished generation
 * stores them. A published edition gets its reader's next number, as on
 * publishing, so create each reader's editions in date order. Stories keep
 * their order within their section.
 */
export async function createEdition(edition: EditionFixture): Promise<{ id: string }> {
  const status = edition.status ?? "published";
  const reader = edition.reader ?? (await owner());
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const {
      rows: [{ id }],
    } = await client.query<{ id: string }>(
      `INSERT INTO daily_news.editions (reader_id, date, status, number, finished_at)
       SELECT $1, $2, $3::text,
              CASE WHEN $3::text = 'published' THEN coalesce(max(number), 0) + 1 END,
              CASE WHEN $3::text <> 'generating' THEN now() END
       FROM daily_news.editions
       WHERE reader_id = $1
       RETURNING id`,
      [reader.id, edition.date, status],
    );

    const positions = new Map<Section, number>();
    for (const story of edition.stories ?? []) {
      const position = positions.get(story.section) ?? 0;
      positions.set(story.section, position + 1);
      const {
        rows: [{ id: storyId }],
      } = await client.query<{ id: string }>(
        `INSERT INTO daily_news.stories
           (edition_id, section, position, is_lead, rating, year, headline, deck, paragraphs)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id`,
        [
          id,
          sectionKeys[story.section],
          position,
          story.lead ?? false,
          story.rating ?? 3,
          story.year ?? null,
          story.headline,
          story.deck ?? null,
          story.paragraphs ?? ["A short story for the morning paper."],
        ],
      );
      for (const [sourcePosition, source] of (story.sources ?? []).entries()) {
        await client.query(
          `INSERT INTO daily_news.story_sources (story_id, position, publication, title, url, published_on)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [storyId, sourcePosition, source.publication, source.title, source.url, source.publishedOn ?? null],
        );
      }
    }

    await client.query("COMMIT");
    return { id };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** The status of the reader's edition for `date`, or null when that day has none. */
export async function getEditionStatus(
  date: string,
  subject = "owner",
): Promise<EditionFixture["status"] | null> {
  const { rows } = await pool.query<{ status: EditionFixture["status"] }>(
    `SELECT status FROM daily_news.editions JOIN daily_news.readers ON readers.id = reader_id
     WHERE date = $1 AND subject = $2`,
    [date, subject],
  );
  return rows[0]?.status ?? null;
}
