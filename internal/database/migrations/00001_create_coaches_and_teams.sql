-- +goose Up
CREATE TABLE coaches (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email         text        NOT NULL,
    password_hash text        NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX coaches_email_key ON coaches (lower(email));

CREATE TABLE teams (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    coach_id    bigint      NOT NULL REFERENCES coaches (id) ON DELETE CASCADE,
    name        text        NOT NULL,
    league      text        NOT NULL DEFAULT '',
    lineup_size smallint    NOT NULL DEFAULT 4 CHECK (lineup_size BETWEEN 1 AND 6),
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX teams_coach_id_idx ON teams (coach_id);

-- +goose Down
DROP TABLE teams;
DROP TABLE coaches;
