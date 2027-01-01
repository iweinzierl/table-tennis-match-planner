// Package strength ranks match days by how strong the team would be.
package strength

import (
	"cmp"
	"math"
	"slices"

	"github.com/iweinzierl/table-tennis-match-planner/internal/availability"
	"github.com/iweinzierl/table-tennis-match-planner/internal/planning"
)

// Day is a match day with the expected lineup. Players are given by ID.
type Day struct {
	Date planning.Date `json:"date"`
	// Strength is the average TTR of the lineup. It is nil when too few
	// players are available for a match.
	Strength *int `json:"strength"`
	// Lineup holds the strongest available players, at most as many as play
	// in a match.
	Lineup      []int64 `json:"lineup"`
	Unavailable []int64 `json:"unavailable"`
	// Unconfirmed holds players who count as available, but have not answered
	// for this day yet.
	Unconfirmed []int64 `json:"unconfirmed"`

	lineupTTR int
}

// Rank returns all match days, strongest first. With equal strength, the day
// with more available players is better, because it leaves more substitutes;
// then the earlier day comes first. Days without a full lineup are last.
func Rank(team availability.Overview) []Day {
	strongestFirst := slices.Clone(team.Players)
	slices.SortStableFunc(strongestFirst, func(a, b availability.PlayerStatus) int {
		return cmp.Compare(b.TTR, a.TTR)
	})
	days := []Day{}
	for _, date := range team.MatchDays {
		days = append(days, newDay(date, strongestFirst, team.LineupSize))
	}
	slices.SortStableFunc(days, func(a, b Day) int {
		return cmp.Or(
			compareBool(a.Strength != nil, b.Strength != nil),
			compareLineups(a, b),
			cmp.Compare(len(a.Unavailable), len(b.Unavailable)),
			a.Date.Compare(b.Date.Time),
		)
	})
	return days
}

func newDay(date planning.Date, strongestFirst []availability.PlayerStatus, lineupSize int) Day {
	day := Day{Date: date, Lineup: []int64{}, Unavailable: []int64{}, Unconfirmed: []int64{}}
	for _, p := range strongestFirst {
		if p.Response != nil && slices.Contains(p.Response.Unavailable, date) {
			day.Unavailable = append(day.Unavailable, p.ID)
			continue
		}
		if !p.IsConfirmed() {
			day.Unconfirmed = append(day.Unconfirmed, p.ID)
		}
		if len(day.Lineup) < lineupSize {
			day.Lineup = append(day.Lineup, p.ID)
			day.lineupTTR += p.TTR
		}
	}
	if len(day.Lineup) == lineupSize {
		average := int(math.Round(float64(day.lineupTTR) / float64(lineupSize)))
		day.Strength = &average
	}
	return day
}

// compareLineups compares the exact sums, since averages are rounded. Lineups
// that are too small are compared by their size only.
func compareLineups(a, b Day) int {
	if a.Strength == nil || b.Strength == nil {
		return cmp.Compare(len(b.Lineup), len(a.Lineup))
	}
	return cmp.Compare(b.lineupTTR, a.lineupTTR)
}

// compareBool puts true first.
func compareBool(a, b bool) int {
	switch {
	case a == b:
		return 0
	case a:
		return -1
	default:
		return 1
	}
}
