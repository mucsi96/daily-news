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

    diesel::joinable!(stories -> editions (edition_id));
    diesel::joinable!(story_sources -> stories (story_id));

    diesel::allow_tables_to_appear_in_same_query!(editions, stories, story_sources,);
}
