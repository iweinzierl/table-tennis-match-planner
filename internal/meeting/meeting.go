// Package meeting plans the matches of a half-season. Before the meeting of
// the coaches, a coach shortlists match days; there, the coaches agree on one
// day for each match.
package meeting

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/iweinzierl/table-tennis-match-planner/internal/availability"
	"github.com/iweinzierl/table-tennis-match-planner/internal/planning"
	"github.com/iweinzierl/table-tennis-match-planner/internal/store"
)

const (
	maxMatches      = 40
	maxNoteLength   = 100
	uniqueViolation = "23505"
)

var (
	// ErrUnknownMatch means that the match does not exist (any more) or does
	// not belong to the coach.
	ErrUnknownMatch = errors.New("unknown match")
	// ErrDateTaken means that the team already plays another match that day.
	ErrDateTaken = errors.New("another match is on this day")
)

// Plan holds the matches in the order of their creation and the days that the
// coach has shortlisted.
type Plan struct {
	Matches   []Match         `json:"matches"`
	Shortlist []planning.Date `json:"shortlist"`
}

// Match is played against another team of the league.
type Match struct {
	ID int64 `json:"id"`
	Details
	// Date is nil until the coaches have agreed on a day.
	Date *planning.Date `json:"date"`
}

// Details is what a coach enters about a match.
type Details struct {
	Opponent string `json:"opponent"`
	IsHome   bool   `json:"isHome"`
	// Time is the local start time, written as "19:30".
	Time string `json:"time"`
	Note string `json:"note"`
}

func (d *Details) normalize() error {
	var err error
	if d.Opponent, err = planning.CleanName("opponent", d.Opponent); err != nil {
		return err
	}
	if start, err := time.Parse("15:04", d.Time); err != nil || start.Format("15:04") != d.Time {
		return planning.InvalidError{Reason: "the time must look like 19:30"}
	}
	d.Note = strings.TrimSpace(d.Note)
	if utf8.RuneCountInString(d.Note) > maxNoteLength {
		return planning.InvalidError{Reason: "the note is too long"}
	}
	return nil
}

// Service reads and changes the plan of a coach's team.
type Service struct {
	pool    *pgxpool.Pool
	queries *store.Queries
}

// NewService returns a service that stores its data in pool.
func NewService(pool *pgxpool.Pool) *Service {
	return &Service{pool: pool, queries: store.New(pool)}
}

// Plan returns the matches and the shortlist. Both are empty as long as the
// coach has no half-season.
func (s *Service) Plan(ctx context.Context, coachID int64) (Plan, error) {
	plan := Plan{Matches: []Match{}, Shortlist: []planning.Date{}}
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
		halfSeasonID, half, err := planning.LoadHalfSeason(ctx, queries, team.ID)
		if err != nil || half == nil {
			return err
		}
		matches, err := queries.ListMatches(ctx, halfSeasonID)
		if err != nil {
			return fmt.Errorf("read matches: %w", err)
		}
		for _, m := range matches {
			match := Match{ID: m.ID, Details: Details{
				Opponent: m.Opponent, IsHome: m.IsHome, Time: m.StartTime, Note: m.Note,
			}}
			if m.AgreedOn.Valid {
				match.Date = &planning.Date{Time: m.AgreedOn.Time}
			}
			plan.Matches = append(plan.Matches, match)
		}
		days, err := queries.ListShortlistedDates(ctx, halfSeasonID)
		if err != nil {
			return fmt.Errorf("read shortlist: %w", err)
		}
		for _, day := range days {
			plan.Shortlist = append(plan.Shortlist, planning.Date{Time: day})
		}
		return nil
	})
	return plan, err
}

// AddMatch adds a match without a date.
func (s *Service) AddMatch(ctx context.Context, coachID int64, details Details) error {
	if err := details.normalize(); err != nil {
		return err
	}
	return s.change(ctx, coachID, func(queries *store.Queries, halfSeasonID int64, _ *planning.HalfSeason) error {
		matches, err := queries.ListMatches(ctx, halfSeasonID)
		if err != nil {
			return fmt.Errorf("read matches: %w", err)
		}
		if len(matches) >= maxMatches {
			return planning.InvalidError{Reason: fmt.Sprintf("at most %d matches are possible", maxMatches)}
		}
		err = queries.CreateMatch(ctx, store.CreateMatchParams{
			HalfSeasonID: halfSeasonID, Opponent: details.Opponent, IsHome: details.IsHome,
			StartTime: details.Time, Note: details.Note,
		})
		if err != nil {
			return fmt.Errorf("create match: %w", err)
		}
		return nil
	})
}

// UpdateMatch changes the details of a match and keeps its date.
func (s *Service) UpdateMatch(ctx context.Context, coachID, matchID int64, details Details) error {
	if err := details.normalize(); err != nil {
		return err
	}
	return s.change(ctx, coachID, func(queries *store.Queries, halfSeasonID int64, _ *planning.HalfSeason) error {
		return expectMatch(queries.UpdateMatch(ctx, store.UpdateMatchParams{
			ID: matchID, HalfSeasonID: halfSeasonID, Opponent: details.Opponent, IsHome: details.IsHome,
			StartTime: details.Time, Note: details.Note,
		}))
	})
}

// DeleteMatch removes a match.
func (s *Service) DeleteMatch(ctx context.Context, coachID, matchID int64) error {
	return s.change(ctx, coachID, func(queries *store.Queries, halfSeasonID int64, _ *planning.HalfSeason) error {
		return expectMatch(queries.DeleteMatch(ctx, store.DeleteMatchParams{ID: matchID, HalfSeasonID: halfSeasonID}))
	})
}

// SetDate stores the day on which the coaches agreed. A nil day makes the
// match open again.
func (s *Service) SetDate(ctx context.Context, coachID, matchID int64, day *planning.Date) error {
	return s.change(ctx, coachID, func(queries *store.Queries, halfSeasonID int64, half *planning.HalfSeason) error {
		agreedOn := pgtype.Date{}
		if day != nil {
			if err := checkMatchDay(half, *day); err != nil {
				return err
			}
			agreedOn = pgtype.Date{Time: day.Time, Valid: true}
		}
		err := expectMatch(queries.SetMatchDate(ctx, store.SetMatchDateParams{
			ID: matchID, HalfSeasonID: halfSeasonID, AgreedOn: agreedOn,
		}))
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == uniqueViolation {
			return ErrDateTaken
		}
		return err
	})
}

// SetShortlisted adds a match day to the shortlist or removes it.
func (s *Service) SetShortlisted(ctx context.Context, coachID int64, day planning.Date, shortlisted bool) error {
	return s.change(ctx, coachID, func(queries *store.Queries, halfSeasonID int64, half *planning.HalfSeason) error {
		if !shortlisted {
			err := queries.RemoveShortlistedDate(ctx, store.RemoveShortlistedDateParams{
				HalfSeasonID: halfSeasonID, Day: day.Time,
			})
			if err != nil {
				return fmt.Errorf("remove from shortlist: %w", err)
			}
			return nil
		}
		if err := checkMatchDay(half, day); err != nil {
			return err
		}
		err := queries.AddShortlistedDate(ctx, store.AddShortlistedDateParams{
			HalfSeasonID: halfSeasonID, Day: day.Time,
		})
		if err != nil {
			return fmt.Errorf("add to shortlist: %w", err)
		}
		return nil
	})
}

// change runs a transaction that holds a lock on the coach's team, so that
// the half-season cannot change meanwhile.
func (s *Service) change(
	ctx context.Context, coachID int64,
	apply func(queries *store.Queries, halfSeasonID int64, half *planning.HalfSeason) error,
) error {
	return pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		teamID, err := queries.LockTeam(ctx, coachID)
		if errors.Is(err, pgx.ErrNoRows) {
			return planning.ErrNoTeam
		}
		if err != nil {
			return fmt.Errorf("lock team: %w", err)
		}
		halfSeasonID, half, err := planning.LoadHalfSeason(ctx, queries, teamID)
		if err != nil {
			return err
		}
		if half == nil {
			return availability.ErrNoHalfSeason
		}
		return apply(queries, halfSeasonID, half)
	})
}

func checkMatchDay(half *planning.HalfSeason, day planning.Date) error {
	if !slices.Contains(half.MatchDays(), day) {
		return planning.InvalidError{Reason: "this is not a match day"}
	}
	return nil
}

func expectMatch(changed int64, err error) error {
	if err != nil {
		return fmt.Errorf("change match: %w", err)
	}
	if changed == 0 {
		return ErrUnknownMatch
	}
	return nil
}
