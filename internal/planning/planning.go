// Package planning holds a coach's team, its players and its half-season.
package planning

import (
	"errors"
	"fmt"
	"slices"
	"strings"
	"unicode/utf8"
)

const (
	maxNameLength     = 100
	maxLineupSize     = 6
	maxPlayers        = 30
	maxTTR            = 3500
	maxHalfSeasonDays = 366
	maxBlockedPeriods = 30
)

// ErrNoTeam means that the coach has to create the team first.
var ErrNoTeam = errors.New("the coach has no team")

// InvalidError describes input that breaks a rule.
type InvalidError struct{ Reason string }

func (e InvalidError) Error() string { return e.Reason }

func invalid(format string, args ...any) error {
	return InvalidError{fmt.Sprintf(format, args...)}
}

// Setup is everything a coach enters before players report their dates. Team
// and HalfSeason are nil until the coach has saved them.
type Setup struct {
	Team       *Team       `json:"team"`
	Players    []Player    `json:"players"`
	HalfSeason *HalfSeason `json:"halfSeason"`
	MatchDays  []Date      `json:"matchDays"`
}

// Team is the coach's team. LineupSize is the number of players in a match.
type Team struct {
	Name       string `json:"name"`
	League     string `json:"league"`
	LineupSize int16  `json:"lineupSize"`
}

// Player belongs to a team. ID is 0 for a player who is not stored yet.
type Player struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
	TTR  int32  `json:"ttr"`
}

// HalfSeason is the period in which matches are planned. Weekdays are ISO
// numbers, 1 for Monday to 7 for Sunday.
type HalfSeason struct {
	Name           string          `json:"name"`
	StartsOn       Date            `json:"startsOn"`
	EndsOn         Date            `json:"endsOn"`
	Weekdays       []int32         `json:"weekdays"`
	BlockedPeriods []BlockedPeriod `json:"blockedPeriods"`
}

// BlockedPeriod is a range without matches, such as school holidays. Both
// days are included.
type BlockedPeriod struct {
	Name     string `json:"name"`
	StartsOn Date   `json:"startsOn"`
	EndsOn   Date   `json:"endsOn"`
}

func (t *Team) normalize() error {
	var err error
	if t.Name, err = CleanName("team name", t.Name); err != nil {
		return err
	}
	t.League = strings.TrimSpace(t.League)
	if utf8.RuneCountInString(t.League) > maxNameLength {
		return invalid("the league is too long")
	}
	if t.LineupSize < 1 || t.LineupSize > maxLineupSize {
		return invalid("the lineup size must be between 1 and %d", maxLineupSize)
	}
	return nil
}

func normalizePlayers(players []Player) error {
	if len(players) > maxPlayers {
		return invalid("a team can have at most %d players", maxPlayers)
	}
	seen := make(map[int64]bool)
	for i := range players {
		p := &players[i]
		var err error
		if p.Name, err = CleanName("player name", p.Name); err != nil {
			return err
		}
		if p.TTR < 1 || p.TTR > maxTTR {
			return invalid("the TTR must be between 1 and %d", maxTTR)
		}
		if p.ID != 0 && seen[p.ID] {
			return invalid("player %d is listed twice", p.ID)
		}
		seen[p.ID] = true
	}
	return nil
}

func (h *HalfSeason) normalize() error {
	var err error
	if h.Name, err = CleanName("half-season name", h.Name); err != nil {
		return err
	}
	if err := checkRange(h.StartsOn, h.EndsOn); err != nil {
		return err
	}
	if h.StartsOn.addDays(maxHalfSeasonDays).Before(h.EndsOn.Time) {
		return invalid("a half-season can last at most %d days", maxHalfSeasonDays)
	}
	slices.Sort(h.Weekdays)
	h.Weekdays = slices.Compact(h.Weekdays)
	if len(h.Weekdays) == 0 {
		return invalid("at least one weekday is required")
	}
	if h.Weekdays[0] < 1 || h.Weekdays[len(h.Weekdays)-1] > 7 {
		return invalid("weekdays must be between 1 and 7")
	}
	if len(h.BlockedPeriods) > maxBlockedPeriods {
		return invalid("at most %d blocked periods are possible", maxBlockedPeriods)
	}
	for i := range h.BlockedPeriods {
		p := &h.BlockedPeriods[i]
		if p.Name, err = CleanName("name of a blocked period", p.Name); err != nil {
			return err
		}
		if err := checkRange(p.StartsOn, p.EndsOn); err != nil {
			return err
		}
	}
	return nil
}

// CleanName trims a required name and limits its length. The field is named in
// the error.
func CleanName(field, value string) (string, error) {
	value = strings.TrimSpace(value)
	if value == "" {
		return "", invalid("the %s is missing", field)
	}
	if utf8.RuneCountInString(value) > maxNameLength {
		return "", invalid("the %s is too long", field)
	}
	return value, nil
}

func checkRange(start, end Date) error {
	if start.IsZero() || end.IsZero() {
		return invalid("start and end date are required")
	}
	if end.Before(start.Time) {
		return invalid("the end date is before the start date")
	}
	return nil
}
