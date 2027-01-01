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

-- name: LockTeamByID :exec
SELECT id FROM teams WHERE id = @id FOR UPDATE;

-- name: SetPlayerLink :execrows
UPDATE players p SET link_token_hash = @token_hash
FROM teams t
WHERE p.id = @player_id AND t.id = p.team_id AND t.coach_id = @coach_id;

-- name: GetPlayerByLink :one
SELECT p.id, p.name, p.team_id, t.name AS team_name
FROM players p JOIN teams t ON t.id = p.team_id
WHERE p.link_token_hash = @token_hash;

-- name: GetPlayerOfCoach :one
SELECT p.id, p.name, p.team_id, t.name AS team_name
FROM players p JOIN teams t ON t.id = p.team_id
WHERE p.id = @player_id AND t.coach_id = @coach_id;

-- name: ListPlayerStatus :many
SELECT id, name, ttr, (link_token_hash IS NOT NULL)::boolean AS has_link
FROM players WHERE team_id = @team_id ORDER BY position;

-- name: ListResponses :many
SELECT player_id, responded_at, entered_by, note, outdated
FROM availability_responses WHERE half_season_id = @half_season_id;

-- name: ListUnavailableDates :many
SELECT player_id, day FROM unavailable_dates WHERE half_season_id = @half_season_id ORDER BY day;

-- name: UpsertResponse :exec
INSERT INTO availability_responses (player_id, half_season_id, entered_by, note)
VALUES (@player_id, @half_season_id, @entered_by, @note)
ON CONFLICT (player_id, half_season_id) DO UPDATE
SET entered_by = excluded.entered_by, note = excluded.note, responded_at = now(), outdated = false;

-- name: DeleteUnavailableDates :exec
DELETE FROM unavailable_dates WHERE player_id = @player_id AND half_season_id = @half_season_id;

-- name: CreateUnavailableDates :exec
INSERT INTO unavailable_dates (player_id, half_season_id, day)
SELECT @player_id, @half_season_id, unnest(@days::date[]);

-- name: MarkResponsesOutdated :exec
UPDATE availability_responses SET outdated = true WHERE half_season_id = @half_season_id;

-- name: ListMatches :many
SELECT id, opponent, is_home, start_time, note, agreed_on
FROM matches WHERE half_season_id = @half_season_id ORDER BY id;

-- name: CreateMatch :exec
INSERT INTO matches (half_season_id, opponent, is_home, start_time, note)
VALUES (@half_season_id, @opponent, @is_home, @start_time, @note);

-- name: UpdateMatch :execrows
UPDATE matches SET opponent = @opponent, is_home = @is_home, start_time = @start_time, note = @note
WHERE id = @id AND half_season_id = @half_season_id;

-- name: SetMatchDate :execrows
UPDATE matches SET agreed_on = @agreed_on WHERE id = @id AND half_season_id = @half_season_id;

-- name: DeleteMatch :execrows
DELETE FROM matches WHERE id = @id AND half_season_id = @half_season_id;

-- name: ListShortlistedDates :many
SELECT day FROM shortlisted_dates WHERE half_season_id = @half_season_id ORDER BY day;

-- name: AddShortlistedDate :exec
INSERT INTO shortlisted_dates (half_season_id, day) VALUES (@half_season_id, @day) ON CONFLICT DO NOTHING;

-- name: RemoveShortlistedDate :exec
DELETE FROM shortlisted_dates WHERE half_season_id = @half_season_id AND day = @day;
