-- +goose Up
CREATE TABLE coach_sessions (
    token_hash bytea PRIMARY KEY,
    coach_id   bigint      NOT NULL REFERENCES coaches (id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);

CREATE INDEX coach_sessions_coach_id_idx ON coach_sessions (coach_id);

-- The first version supports one team per coach and one half-season per team.
DROP INDEX teams_coach_id_idx;
ALTER TABLE teams ADD CONSTRAINT teams_coach_id_key UNIQUE (coach_id);

CREATE TABLE players (
    id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    team_id  bigint  NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
    position integer NOT NULL CHECK (position > 0),
    name     text    NOT NULL,
    ttr      integer NOT NULL CHECK (ttr > 0),
    -- Deferred, so that a transaction can swap two players.
    CONSTRAINT players_team_id_position_key UNIQUE (team_id, position) DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE half_seasons (
    id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    team_id   bigint    NOT NULL CONSTRAINT half_seasons_team_id_key UNIQUE REFERENCES teams (id) ON DELETE CASCADE,
    name      text      NOT NULL,
    starts_on date      NOT NULL,
    ends_on   date      NOT NULL,
    -- ISO weekdays, 1 = Monday to 7 = Sunday.
    weekdays  integer[] NOT NULL CHECK (cardinality(weekdays) > 0 AND weekdays <@ ARRAY[1, 2, 3, 4, 5, 6, 7]),
    CHECK (starts_on <= ends_on)
);

CREATE TABLE blocked_periods (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    half_season_id bigint NOT NULL REFERENCES half_seasons (id) ON DELETE CASCADE,
    name           text   NOT NULL,
    starts_on      date   NOT NULL,
    ends_on        date   NOT NULL,
    CHECK (starts_on <= ends_on)
);

CREATE INDEX blocked_periods_half_season_id_idx ON blocked_periods (half_season_id);

-- +goose Down
DROP TABLE blocked_periods;
DROP TABLE half_seasons;
DROP TABLE players;
ALTER TABLE teams DROP CONSTRAINT teams_coach_id_key;
CREATE INDEX teams_coach_id_idx ON teams (coach_id);
DROP TABLE coach_sessions;
