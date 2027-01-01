-- +goose Up
-- The personal link contains a token; only its hash is stored.
ALTER TABLE players ADD COLUMN link_token_hash bytea UNIQUE;

CREATE TABLE availability_responses (
    player_id      bigint      NOT NULL REFERENCES players (id) ON DELETE CASCADE,
    half_season_id bigint      NOT NULL REFERENCES half_seasons (id) ON DELETE CASCADE,
    responded_at   timestamptz NOT NULL DEFAULT now(),
    entered_by     text        NOT NULL CHECK (entered_by IN ('player', 'coach')),
    note           text        NOT NULL DEFAULT '',
    -- Set when match days were added after the response.
    outdated       boolean     NOT NULL DEFAULT false,
    PRIMARY KEY (player_id, half_season_id)
);

CREATE INDEX availability_responses_half_season_id_idx ON availability_responses (half_season_id);

CREATE TABLE unavailable_dates (
    player_id      bigint NOT NULL,
    half_season_id bigint NOT NULL,
    day            date   NOT NULL,
    PRIMARY KEY (player_id, half_season_id, day),
    FOREIGN KEY (player_id, half_season_id) REFERENCES availability_responses ON DELETE CASCADE
);

-- +goose Down
DROP TABLE unavailable_dates;
DROP TABLE availability_responses;
ALTER TABLE players DROP COLUMN link_token_hash;
