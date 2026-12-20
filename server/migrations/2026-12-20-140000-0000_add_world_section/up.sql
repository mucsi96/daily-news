-- A World section, between Europe and Hungary in the paper's order.
ALTER TABLE stories
    DROP CONSTRAINT stories_section_check,
    ADD CONSTRAINT stories_section_check CHECK (section IN (
        'birmensdorf', 'zurich', 'switzerland', 'europe', 'world', 'hungary', 'ukraine', 'on_this_day'
    ));
