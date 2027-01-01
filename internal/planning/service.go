package planning

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/iweinzierl/table-tennis-match-planner/internal/store"
)

// Service reads and changes the setup of a coach. Every method works only on
// the team of the given coach.
type Service struct {
	pool    *pgxpool.Pool
	queries *store.Queries
}

// NewService returns a service that stores its data in pool.
func NewService(pool *pgxpool.Pool) *Service {
	return &Service{pool: pool, queries: store.New(pool)}
}

// Setup returns what the coach has entered so far.
func (s *Service) Setup(ctx context.Context, coachID int64) (Setup, error) {
	setup := Setup{Players: []Player{}, MatchDays: []Date{}}

	// One snapshot, so that a concurrent change cannot mix old and new data.
	options := pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly}
	err := pgx.BeginTxFunc(ctx, s.pool, options, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		team, err := queries.GetTeam(ctx, coachID)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("read team: %w", err)
		}
		setup.Team = &Team{Name: team.Name, League: team.League, LineupSize: team.LineupSize}

		players, err := queries.ListPlayers(ctx, team.ID)
		if err != nil {
			return fmt.Errorf("read players: %w", err)
		}
		for _, p := range players {
			setup.Players = append(setup.Players, Player{ID: p.ID, Name: p.Name, TTR: p.Ttr})
		}

		_, setup.HalfSeason, err = LoadHalfSeason(ctx, queries, team.ID)
		if setup.HalfSeason != nil {
			setup.MatchDays = setup.HalfSeason.MatchDays()
		}
		return err
	})
	if err != nil {
		return Setup{}, err
	}
	return setup, nil
}

// LoadHalfSeason returns the team's half-season and its ID, or nil if there is
// none.
func LoadHalfSeason(ctx context.Context, queries *store.Queries, teamID int64) (int64, *HalfSeason, error) {
	row, err := queries.GetHalfSeason(ctx, teamID)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, nil, nil
	}
	if err != nil {
		return 0, nil, fmt.Errorf("read half-season: %w", err)
	}
	periods, err := queries.ListBlockedPeriods(ctx, row.ID)
	if err != nil {
		return 0, nil, fmt.Errorf("read blocked periods: %w", err)
	}
	half := &HalfSeason{
		Name:           row.Name,
		StartsOn:       Date{row.StartsOn},
		EndsOn:         Date{row.EndsOn},
		Weekdays:       row.Weekdays,
		BlockedPeriods: []BlockedPeriod{},
	}
	for _, p := range periods {
		half.BlockedPeriods = append(half.BlockedPeriods,
			BlockedPeriod{Name: p.Name, StartsOn: Date{p.StartsOn}, EndsOn: Date{p.EndsOn}})
	}
	return row.ID, half, nil
}

// SaveTeam creates or changes the coach's team.
func (s *Service) SaveTeam(ctx context.Context, coachID int64, team Team) error {
	if err := team.normalize(); err != nil {
		return err
	}
	err := s.queries.UpsertTeam(ctx, store.UpsertTeamParams{
		CoachID: coachID, Name: team.Name, League: team.League, LineupSize: team.LineupSize,
	})
	if err != nil {
		return fmt.Errorf("save team: %w", err)
	}
	return nil
}

// SavePlayers replaces the list of players. Their order is their position in
// the team. Players who keep their ID keep everything attached to them.
func (s *Service) SavePlayers(ctx context.Context, coachID int64, players []Player) error {
	if err := normalizePlayers(players); err != nil {
		return err
	}
	return s.changeTeam(ctx, coachID, func(queries *store.Queries, teamID int64) error {
		keep := []int64{} // a nil slice would become NULL and delete nobody
		for _, p := range players {
			if p.ID != 0 {
				keep = append(keep, p.ID)
			}
		}
		err := queries.DeletePlayersExcept(ctx, store.DeletePlayersExceptParams{TeamID: teamID, KeepIds: keep})
		if err != nil {
			return fmt.Errorf("delete players: %w", err)
		}
		for i, p := range players {
			if err := savePlayer(ctx, queries, teamID, int32(i+1), p); err != nil {
				return err
			}
		}
		return nil
	})
}

func savePlayer(ctx context.Context, queries *store.Queries, teamID int64, position int32, p Player) error {
	if p.ID == 0 {
		err := queries.CreatePlayer(ctx, store.CreatePlayerParams{
			TeamID: teamID, Position: position, Name: p.Name, Ttr: p.TTR,
		})
		if err != nil {
			return fmt.Errorf("create player: %w", err)
		}
		return nil
	}
	updated, err := queries.UpdatePlayer(ctx, store.UpdatePlayerParams{
		ID: p.ID, TeamID: teamID, Position: position, Name: p.Name, Ttr: p.TTR,
	})
	if err != nil {
		return fmt.Errorf("update player: %w", err)
	}
	if updated == 0 {
		return invalid("player %d does not belong to the team", p.ID)
	}
	return nil
}

// SaveHalfSeason creates or changes the half-season of the coach's team. When
// this adds match days, players who have already answered are asked again.
func (s *Service) SaveHalfSeason(ctx context.Context, coachID int64, half HalfSeason) error {
	if err := half.normalize(); err != nil {
		return err
	}
	return s.changeTeam(ctx, coachID, func(queries *store.Queries, teamID int64) error {
		_, previous, err := LoadHalfSeason(ctx, queries, teamID)
		if err != nil {
			return err
		}
		id, err := queries.UpsertHalfSeason(ctx, store.UpsertHalfSeasonParams{
			TeamID: teamID, Name: half.Name,
			StartsOn: half.StartsOn.Time, EndsOn: half.EndsOn.Time, Weekdays: half.Weekdays,
		})
		if err != nil {
			return fmt.Errorf("save half-season: %w", err)
		}
		if err := queries.DeleteBlockedPeriods(ctx, id); err != nil {
			return fmt.Errorf("delete blocked periods: %w", err)
		}
		for _, p := range half.BlockedPeriods {
			err := queries.CreateBlockedPeriod(ctx, store.CreateBlockedPeriodParams{
				HalfSeasonID: id, Name: p.Name, StartsOn: p.StartsOn.Time, EndsOn: p.EndsOn.Time,
			})
			if err != nil {
				return fmt.Errorf("save blocked period: %w", err)
			}
		}
		if previous != nil && hasNewDays(previous.MatchDays(), half.MatchDays()) {
			if err := queries.MarkResponsesOutdated(ctx, id); err != nil {
				return fmt.Errorf("mark responses as outdated: %w", err)
			}
		}
		return nil
	})
}

// changeTeam runs change in a transaction that holds a lock on the coach's
// team, so that two saves cannot interleave.
func (s *Service) changeTeam(
	ctx context.Context, coachID int64, change func(queries *store.Queries, teamID int64) error,
) error {
	return pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		teamID, err := queries.LockTeam(ctx, coachID)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNoTeam
		}
		if err != nil {
			return fmt.Errorf("lock team: %w", err)
		}
		return change(queries, teamID)
	})
}
