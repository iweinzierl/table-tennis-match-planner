-- +goose Up
CREATE TABLE matches (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    half_season_id bigint  NOT NULL REFERENCES half_seasons (id) ON DELETE CASCADE,
    opponent       text    NOT NULL,
    is_home        boolean NOT NULL,
    -- Local time of the venue as HH:MM.
    start_time     text    NOT NULL CHECK (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    note           text    NOT NULL DEFAULT '',
    -- NULL until both teams have agreed on a day.
    agreed_on      date,
    CONSTRAINT matches_half_season_id_agreed_on_key UNIQUE (half_season_id, agreed_on)
);

CREATE TABLE shortlisted_dates (
    half_season_id bigint NOT NULL REFERENCES half_seasons (id) ON DELETE CASCADE,
    day            date   NOT NULL,
    PRIMARY KEY (half_season_id, day)
);

-- +goose Down
DROP TABLE shortlisted_dates;
DROP TABLE matches;
