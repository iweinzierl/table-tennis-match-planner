-- name: UpsertCoach :one
INSERT INTO coaches (email, password_hash)
VALUES (@email, @password_hash)
ON CONFLICT (lower(email)) DO UPDATE SET password_hash = excluded.password_hash
RETURNING id;

-- name: GetCoachByEmail :one
SELECT id, password_hash FROM coaches WHERE lower(email) = lower(@email);

-- name: CreateCoachSession :exec
INSERT INTO coach_sessions (token_hash, coach_id, expires_at) VALUES (@token_hash, @coach_id, @expires_at);

-- name: GetCoachBySession :one
SELECT c.id, c.email
FROM coach_sessions s JOIN coaches c ON c.id = s.coach_id
WHERE s.token_hash = @token_hash AND s.expires_at > now();

-- name: DeleteCoachSession :exec
DELETE FROM coach_sessions WHERE token_hash = @token_hash;

-- name: DeleteSessionsOfCoach :exec
DELETE FROM coach_sessions WHERE coach_id = @coach_id;

-- name: DeleteExpiredCoachSessions :exec
DELETE FROM coach_sessions WHERE expires_at <= now();

-- name: GetTeam :one
SELECT id, name, league, lineup_size FROM teams WHERE coach_id = @coach_id;

-- name: LockTeam :one
SELECT id FROM teams WHERE coach_id = @coach_id FOR UPDATE;

-- name: UpsertTeam :exec
INSERT INTO teams (coach_id, name, league, lineup_size)
VALUES (@coach_id, @name, @league, @lineup_size)
ON CONFLICT (coach_id) DO UPDATE
SET name = excluded.name, league = excluded.league, lineup_size = excluded.lineup_size;

-- name: ListPlayers :many
SELECT id, name, ttr FROM players WHERE team_id = @team_id ORDER BY position;

-- name: CreatePlayer :exec
INSERT INTO players (team_id, position, name, ttr) VALUES (@team_id, @position, @name, @ttr);

-- name: UpdatePlayer :execrows
UPDATE players SET position = @position, name = @name, ttr = @ttr WHERE id = @id AND team_id = @team_id;

-- name: DeletePlayersExcept :exec
DELETE FROM players WHERE team_id = @team_id AND id <> ALL (@keep_ids::bigint[]);

-- name: GetHalfSeason :one
SELECT id, name, starts_on, ends_on, weekdays FROM half_seasons WHERE team_id = @team_id;

-- name: UpsertHalfSeason :one
INSERT INTO half_seasons (team_id, name, starts_on, ends_on, weekdays)
VALUES (@team_id, @name, @starts_on, @ends_on, @weekdays)
ON CONFLICT (team_id) DO UPDATE
SET name = excluded.name, starts_on = excluded.starts_on, ends_on = excluded.ends_on, weekdays = excluded.weekdays
RETURNING id;

-- name: ListBlockedPeriods :many
SELECT name, starts_on, ends_on FROM blocked_periods WHERE half_season_id = @half_season_id ORDER BY starts_on, id;

-- name: CreateBlockedPeriod :exec
INSERT INTO blocked_periods (half_season_id, name, starts_on, ends_on)
VALUES (@half_season_id, @name, @starts_on, @ends_on);

-- name: DeleteBlockedPeriods :exec
DELETE FROM blocked_periods WHERE half_season_id = @half_season_id;
