// Package availability collects the match days on which players cannot play.
// Players are available unless they say otherwise.
package availability

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/iweinzierl/table-tennis-match-planner/internal/planning"
	"github.com/iweinzierl/table-tennis-match-planner/internal/store"
)

const maxNoteLength = 300

var (
	// ErrUnknownPlayer means that the link is not valid (any more) or that
	// the player does not belong to the coach.
	ErrUnknownPlayer = errors.New("unknown player")
	// ErrNoHalfSeason means that the coach has not planned a half-season yet.
	ErrNoHalfSeason = errors.New("the team has no half-season")
)

// Schedule is what players need to know about the half-season. HalfSeason is
// nil until the coach has saved it.
type Schedule struct {
	TeamName   string               `json:"teamName"`
	HalfSeason *planning.HalfSeason `json:"halfSeason"`
	MatchDays  []planning.Date      `json:"matchDays"`
}

// Response is a player's latest answer.
type Response struct {
	RespondedAt time.Time `json:"respondedAt"`
	// EnteredBy is "player" or "coach".
	EnteredBy string `json:"enteredBy"`
	Note      string `json:"note"`
	// Outdated means that match days were added since.
	Outdated    bool            `json:"outdated"`
	Unavailable []planning.Date `json:"unavailable"`
}

// Sheet is what a personal link shows. It contains no other player.
type Sheet struct {
	Schedule
	PlayerName string    `json:"playerName"`
	Response   *Response `json:"response"`
}

// Overview shows a coach the responses of the whole team.
type Overview struct {
	Schedule
	// LineupSize is the number of players in a match.
	LineupSize int            `json:"lineupSize"`
	Players    []PlayerStatus `json:"players"`
}

// PlayerStatus is one player in the overview. Response is nil while the
// player has not answered.
type PlayerStatus struct {
	ID       int64     `json:"id"`
	Name     string    `json:"name"`
	TTR      int       `json:"ttr"`
	HasLink  bool      `json:"hasLink"`
	Response *Response `json:"response"`
}

// IsConfirmed reports whether the player has answered for all match days.
func (p PlayerStatus) IsConfirmed() bool {
	return p.Response != nil && !p.Response.Outdated
}

// Answer is the input of a player, or of the coach on the player's behalf.
type Answer struct {
	Note        string          `json:"note"`
	Unavailable []planning.Date `json:"unavailable"`
}

// Service reads and stores responses.
type Service struct {
	pool    *pgxpool.Pool
	queries *store.Queries
}

// NewService returns a service that stores its data in pool.
func NewService(pool *pgxpool.Pool) *Service {
	return &Service{pool: pool, queries: store.New(pool)}
}

// CreateLink returns the token of a new personal link for the player. A
// previous link stops working.
func (s *Service) CreateLink(ctx context.Context, coachID, playerID int64) (string, error) {
	token := rand.Text()
	updated, err := s.queries.SetPlayerLink(ctx, store.SetPlayerLinkParams{
		TokenHash: hashToken(token), PlayerID: playerID, CoachID: coachID,
	})
	if err != nil {
		return "", fmt.Errorf("save link: %w", err)
	}
	if updated == 0 {
		return "", ErrUnknownPlayer
	}
	return token, nil
}

// Sheet returns the dates of the player who owns the link.
func (s *Service) Sheet(ctx context.Context, token string) (Sheet, error) {
	var sheet Sheet
	err := s.read(ctx, func(queries *store.Queries) error {
		player, err := queries.GetPlayerByLink(ctx, hashToken(token))
		if err != nil {
			return playerError(err)
		}
		schedule, halfSeasonID, err := loadSchedule(ctx, queries, player.TeamID, player.TeamName)
		if err != nil {
			return err
		}
		responses, err := loadResponses(ctx, queries, halfSeasonID, schedule.MatchDays)
		if err != nil {
			return err
		}
		sheet = Sheet{Schedule: schedule, PlayerName: player.Name, Response: responses[player.ID]}
		return nil
	})
	return sheet, err
}

// Overview returns the responses of the coach's team.
func (s *Service) Overview(ctx context.Context, coachID int64) (Overview, error) {
	overview := Overview{Schedule: Schedule{MatchDays: []planning.Date{}}, Players: []PlayerStatus{}}
	err := s.read(ctx, func(queries *store.Queries) error {
		team, err := queries.GetTeam(ctx, coachID)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("read team: %w", err)
		}
		schedule, halfSeasonID, err := loadSchedule(ctx, queries, team.ID, team.Name)
		if err != nil {
			return err
		}
		overview.Schedule = schedule
		overview.LineupSize = int(team.LineupSize)
		responses, err := loadResponses(ctx, queries, halfSeasonID, schedule.MatchDays)
		if err != nil {
			return err
		}
		players, err := queries.ListPlayerStatus(ctx, team.ID)
		if err != nil {
			return fmt.Errorf("read players: %w", err)
		}
		for _, p := range players {
			overview.Players = append(overview.Players,
				PlayerStatus{ID: p.ID, Name: p.Name, TTR: int(p.Ttr), HasLink: p.HasLink, Response: responses[p.ID]})
		}
		return nil
	})
	return overview, err
}

// AnswerAsPlayer stores the answer of the player who owns the link.
func (s *Service) AnswerAsPlayer(ctx context.Context, token string, answer Answer) error {
	return s.answer(ctx, answer, "player", func(queries *store.Queries) (playerID, teamID int64, err error) {
		player, err := queries.GetPlayerByLink(ctx, hashToken(token))
		return player.ID, player.TeamID, err
	})
}

// AnswerAsCoach stores an answer that the coach received in another way.
func (s *Service) AnswerAsCoach(ctx context.Context, coachID, playerID int64, answer Answer) error {
	return s.answer(ctx, answer, "coach", func(queries *store.Queries) (int64, int64, error) {
		player, err := queries.GetPlayerOfCoach(ctx, store.GetPlayerOfCoachParams{PlayerID: playerID, CoachID: coachID})
		return player.ID, player.TeamID, err
	})
}

func (s *Service) answer(
	ctx context.Context, answer Answer, enteredBy string,
	findPlayer func(*store.Queries) (playerID, teamID int64, err error),
) error {
	note := strings.TrimSpace(answer.Note)
	if utf8.RuneCountInString(note) > maxNoteLength {
		return planning.InvalidError{Reason: "the note is too long"}
	}
	return pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		playerID, teamID, err := findPlayer(queries)
		if err != nil {
			return playerError(err)
		}
		// The coach must not change the match days while they are compared.
		if err := queries.LockTeamByID(ctx, teamID); err != nil {
			return fmt.Errorf("lock team: %w", err)
		}
		halfSeasonID, half, err := planning.LoadHalfSeason(ctx, queries, teamID)
		if err != nil {
			return err
		}
		if half == nil {
			return ErrNoHalfSeason
		}
		err = queries.UpsertResponse(ctx, store.UpsertResponseParams{
			PlayerID: playerID, HalfSeasonID: halfSeasonID, EnteredBy: enteredBy, Note: note,
		})
		if err != nil {
			return fmt.Errorf("save response: %w", err)
		}
		err = queries.DeleteUnavailableDates(ctx, store.DeleteUnavailableDatesParams{
			PlayerID: playerID, HalfSeasonID: halfSeasonID,
		})
		if err != nil {
			return fmt.Errorf("delete dates: %w", err)
		}
		// Days that are no match days (any more) do not matter, so an answer
		// from a page that was opened earlier is still welcome.
		days := []time.Time{}
		for _, day := range half.MatchDays() {
			if slices.Contains(answer.Unavailable, day) {
				days = append(days, day.Time)
			}
		}
		err = queries.CreateUnavailableDates(ctx, store.CreateUnavailableDatesParams{
			PlayerID: playerID, HalfSeasonID: halfSeasonID, Days: days,
		})
		if err != nil {
			return fmt.Errorf("save dates: %w", err)
		}
		return nil
	})
}

// read runs load on one snapshot of the database.
func (s *Service) read(ctx context.Context, load func(*store.Queries) error) error {
	options := pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly}
	return pgx.BeginTxFunc(ctx, s.pool, options, func(tx pgx.Tx) error {
		return load(s.queries.WithTx(tx))
	})
}

func loadSchedule(
	ctx context.Context, queries *store.Queries, teamID int64, teamName string,
) (schedule Schedule, halfSeasonID int64, err error) {
	halfSeasonID, half, err := planning.LoadHalfSeason(ctx, queries, teamID)
	if err != nil {
		return Schedule{}, 0, err
	}
	schedule = Schedule{TeamName: teamName, HalfSeason: half, MatchDays: []planning.Date{}}
	if half != nil {
		schedule.MatchDays = half.MatchDays()
	}
	return schedule, halfSeasonID, nil
}

// loadResponses returns the responses by player. Stored dates that are no
// match days any more are left out.
func loadResponses(
	ctx context.Context, queries *store.Queries, halfSeasonID int64, matchDays []planning.Date,
) (map[int64]*Response, error) {
	rows, err := queries.ListResponses(ctx, halfSeasonID)
	if err != nil {
		return nil, fmt.Errorf("read responses: %w", err)
	}
	responses := make(map[int64]*Response)
	for _, r := range rows {
		responses[r.PlayerID] = &Response{
			RespondedAt: r.RespondedAt, EnteredBy: r.EnteredBy, Note: r.Note, Outdated: r.Outdated,
			Unavailable: []planning.Date{},
		}
	}
	dates, err := queries.ListUnavailableDates(ctx, halfSeasonID)
	if err != nil {
		return nil, fmt.Errorf("read dates: %w", err)
	}
	for _, d := range dates {
		day := planning.Date{Time: d.Day}
		if slices.Contains(matchDays, day) {
			r := responses[d.PlayerID]
			r.Unavailable = append(r.Unavailable, day)
		}
	}
	return responses, nil
}

func playerError(err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrUnknownPlayer
	}
	return fmt.Errorf("find player: %w", err)
}

// hashToken keeps usable links out of the database. Tokens are random, so
// they need no slow hash.
func hashToken(token string) []byte {
	hash := sha256.Sum256([]byte(token))
	return hash[:]
}
