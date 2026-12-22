// @generated automatically by Diesel CLI.

pub mod daily_news {
    diesel::table! {
        daily_news.editions (id) {
            id -> Int8,
            date -> Date,
            status -> Text,
            number -> Nullable<Int4>,
            started_at -> Timestamptz,
            finished_at -> Nullable<Timestamptz>,
            reader_id -> Int8,
        }
    }

    diesel::table! {
        daily_news.readers (id) {
            id -> Int8,
            subject -> Nullable<Text>,
            last_seen_at -> Timestamptz,
            on_this_day -> Bool,
            regions -> Array<Nullable<Text>>,
            preferred_topics -> Array<Nullable<Text>>,
            excluded_topics -> Array<Nullable<Text>>,
        }
    }

    diesel::table! {
        daily_news.stories (id) {
            id -> Int8,
            edition_id -> Int8,
            section -> Text,
            position -> Int4,
            is_lead -> Bool,
            rating -> Int2,
            year -> Nullable<Int4>,
            headline -> Text,
            deck -> Nullable<Text>,
            paragraphs -> Array<Nullable<Text>>,
        }
    }

    diesel::table! {
        daily_news.story_sources (id) {
            id -> Int8,
            story_id -> Int8,
            position -> Int4,
            publication -> Text,
            title -> Text,
            url -> Text,
            published_on -> Nullable<Date>,
        }
    }

    diesel::joinable!(editions -> readers (reader_id));
    diesel::joinable!(stories -> editions (edition_id));
    diesel::joinable!(story_sources -> stories (story_id));

    diesel::allow_tables_to_appear_in_same_query!(editions, readers, stories, story_sources,);
}
