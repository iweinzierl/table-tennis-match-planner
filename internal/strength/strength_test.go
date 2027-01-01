package strength

import (
	"slices"
	"testing"
	"time"

	"github.com/iweinzierl/table-tennis-match-planner/internal/availability"
	"github.com/iweinzierl/table-tennis-match-planner/internal/planning"
)

// day returns a date in January 2027.
func day(number int) planning.Date {
	return planning.Date{Time: time.Date(2027, time.January, number, 0, 0, 0, 0, time.UTC)}
}

// player has answered and is missing on the given days in January.
func player(id int64, ttr int, missing ...int) availability.PlayerStatus {
	response := &availability.Response{}
	for _, number := range missing {
		response.Unavailable = append(response.Unavailable, day(number))
	}
	return availability.PlayerStatus{ID: id, TTR: ttr, Response: response}
}

func team(lineupSize, matchDays int, players ...availability.PlayerStatus) availability.Overview {
	overview := availability.Overview{LineupSize: lineupSize, Players: players}
	for number := range matchDays {
		overview.MatchDays = append(overview.MatchDays, day(number+1))
	}
	return overview
}

func order(days []Day) []int {
	var out []int
	for _, d := range days {
		out = append(out, d.Date.Day())
	}
	return out
}

func TestRankUsesBestAvailablePlayers(t *testing.T) {
	// The squad of the design: six players, four of them play.
	days := Rank(team(4, 3,
		player(1, 1685, 2), player(2, 1640), player(3, 1595), player(4, 1560), player(5, 1520, 3), player(6, 1490)))

	if got := order(days); !slices.Equal(got, []int{1, 3, 2}) {
		t.Errorf("order = %v", got)
	}
	full, withoutSubstitute, withoutBest := days[0], days[1], days[2]
	if *full.Strength != 1620 || !slices.Equal(full.Lineup, []int64{1, 2, 3, 4}) {
		t.Errorf("full squad = %+v", full)
	}
	if *withoutSubstitute.Strength != 1620 || !slices.Equal(withoutSubstitute.Unavailable, []int64{5}) {
		t.Errorf("without a substitute = %+v", withoutSubstitute)
	}
	if *withoutBest.Strength != 1579 || !slices.Equal(withoutBest.Lineup, []int64{2, 3, 4, 5}) {
		t.Errorf("without the best player = %+v", withoutBest)
	}
}

func TestLineupFollowsTTRInsteadOfPosition(t *testing.T) {
	days := Rank(team(1, 1, player(1, 1500), player(2, 1600)))
	if !slices.Equal(days[0].Lineup, []int64{2}) {
		t.Errorf("lineup = %v", days[0].Lineup)
	}
}

func TestDaysWithoutFullLineupAreLast(t *testing.T) {
	// On day 1 only the two strongest are left. Their average would be the
	// highest of all.
	days := Rank(team(3, 4,
		player(1, 1700, 2, 4), player(2, 1690, 4), player(3, 1400, 1, 4), player(4, 1300, 1)))
	if got := order(days); !slices.Equal(got, []int{3, 2, 1, 4}) {
		t.Errorf("order = %v", got)
	}
	for _, d := range days[2:] {
		if d.Strength != nil {
			t.Errorf("day %d has strength %d", d.Date.Day(), *d.Strength)
		}
	}
}

func TestEqualAveragesAreComparedExactly(t *testing.T) {
	// 1500.5 and 1501 are both shown as 1501.
	days := Rank(team(2, 2, player(1, 1501), player(2, 1500, 2), player(3, 1501, 1)))
	if got := order(days); !slices.Equal(got, []int{2, 1}) || *days[0].Strength != *days[1].Strength {
		t.Errorf("order = %v", got)
	}
}

func TestPlayersWithoutCurrentAnswerCountAsAvailable(t *testing.T) {
	silent := availability.PlayerStatus{ID: 1, TTR: 1700}
	outdated := player(2, 1600, 2)
	outdated.Response.Outdated = true
	days := Rank(team(1, 2, silent, outdated, player(3, 1500)))

	first, second := days[0], days[1]
	if *first.Strength != 1700 || !slices.Equal(first.Unconfirmed, []int64{1, 2}) {
		t.Errorf("day 1 = %+v", first)
	}
	if !slices.Equal(second.Unavailable, []int64{2}) || !slices.Equal(second.Unconfirmed, []int64{1}) {
		t.Errorf("day 2 = %+v", second)
	}
}

func TestRankWithoutData(t *testing.T) {
	if days := Rank(availability.Overview{}); days == nil || len(days) != 0 {
		t.Errorf("days = %v", days)
	}
	if days := Rank(team(4, 1)); days[0].Strength != nil {
		t.Error("a team without players has a strength")
	}
}
