package planning

import (
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/iweinzierl/table-tennis-match-planner/internal/database"
	"github.com/iweinzierl/table-tennis-match-planner/internal/database/dbtest"
)

func date(t *testing.T, value string) Date {
	t.Helper()
	var d Date
	if err := d.UnmarshalText([]byte(value)); err != nil {
		t.Fatal(err)
	}
	return d
}

func format(days []Date) string {
	var out []string
	for _, d := range days {
		out = append(out, d.Format(time.DateOnly))
	}
	return strings.Join(out, " ")
}

func TestMatchDays(t *testing.T) {
	d := func(value string) Date { return date(t, value) }
	tests := []struct {
		name string
		half HalfSeason
		want string
	}{
		{
			"includes first and last day",
			HalfSeason{StartsOn: d("2027-01-04"), EndsOn: d("2027-01-11"), Weekdays: []int32{1}},
			"2027-01-04 2027-01-11",
		},
		{
			"combines weekdays in date order, Sunday is 7",
			HalfSeason{StartsOn: d("2027-01-04"), EndsOn: d("2027-01-17"), Weekdays: []int32{5, 7}},
			"2027-01-08 2027-01-10 2027-01-15 2027-01-17",
		},
		{
			"crosses the start of daylight saving time on 28 March",
			HalfSeason{StartsOn: d("2027-03-26"), EndsOn: d("2027-03-30"), Weekdays: []int32{1, 2, 3, 4, 5, 6, 7}},
			"2027-03-26 2027-03-27 2027-03-28 2027-03-29 2027-03-30",
		},
		{
			"leaves out blocked periods including their edges",
			HalfSeason{
				StartsOn: d("2027-01-04"), EndsOn: d("2027-02-01"), Weekdays: []int32{1},
				BlockedPeriods: []BlockedPeriod{
					{StartsOn: d("2027-01-11"), EndsOn: d("2027-01-18")},
					{StartsOn: d("2027-01-18"), EndsOn: d("2027-01-18")},
				},
			},
			"2027-01-04 2027-01-25 2027-02-01",
		},
		{
			"can be empty",
			HalfSeason{StartsOn: d("2027-01-05"), EndsOn: d("2027-01-06"), Weekdays: []int32{1}},
			"",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := format(tt.half.MatchDays()); got != tt.want {
				t.Errorf("got  %s\nwant %s", got, tt.want)
			}
		})
	}
}

func TestDateJSON(t *testing.T) {
	var d Date
	if err := json.Unmarshal([]byte(`"2027-01-31"`), &d); err != nil {
		t.Fatal(err)
	}
	if out, err := json.Marshal(d); err != nil || string(out) != `"2027-01-31"` {
		t.Errorf("got %s, %v", out, err)
	}
	for _, bad := range []string{`"2027-02-30"`, `"31.01.2027"`, `20270131`, `null`, `"2027-01-31T00:00:00Z"`} {
		if err := json.Unmarshal([]byte(bad), &d); err == nil {
			t.Errorf("%s was accepted", bad)
		}
	}
}

func TestNormalizeRejectsInvalidInput(t *testing.T) {
	start, end := date(t, "2027-01-04"), date(t, "2027-04-30")
	half := func(change func(*HalfSeason)) error {
		h := HalfSeason{Name: "Rückrunde", StartsOn: start, EndsOn: end, Weekdays: []int32{1}}
		change(&h)
		return h.normalize()
	}
	if err := half(func(*HalfSeason) {}); err != nil {
		t.Fatalf("valid half-season: %v", err)
	}
	tests := map[string]error{
		"blank team name":    (&Team{Name: "  ", LineupSize: 4}).normalize(),
		"lineup of 0":        (&Team{Name: "A", LineupSize: 0}).normalize(),
		"lineup of 7":        (&Team{Name: "A", LineupSize: 7}).normalize(),
		"long league":        (&Team{Name: "A", League: strings.Repeat("ä", 101), LineupSize: 4}).normalize(),
		"player without TTR": normalizePlayers([]Player{{Name: "Ada"}}),
		"blank player":       normalizePlayers([]Player{{TTR: 1500}}),
		"duplicate player":   normalizePlayers([]Player{{1, "Ada", 1500}, {1, "Ada", 1500}}),
		"too many players":   normalizePlayers(make([]Player, maxPlayers+1)),
		"no dates":           half(func(h *HalfSeason) { h.StartsOn = Date{} }),
		"reversed dates":     half(func(h *HalfSeason) { h.StartsOn, h.EndsOn = end, start }),
		"endless":            half(func(h *HalfSeason) { h.EndsOn = date(t, "2037-01-01") }),
		"no weekday":         half(func(h *HalfSeason) { h.Weekdays = nil }),
		"weekday 0":          half(func(h *HalfSeason) { h.Weekdays = []int32{0} }),
		"weekday 8":          half(func(h *HalfSeason) { h.Weekdays = []int32{8} }),
		"reversed period": half(func(h *HalfSeason) {
			h.BlockedPeriods = []BlockedPeriod{{"Ferien", end, start}}
		}),
	}
	for name, err := range tests {
		if _, ok := errors.AsType[InvalidError](err); !ok {
			t.Errorf("%s: error = %v", name, err)
		}
	}
}

// newTestService returns a service and the IDs of two coaches.
func newTestService(t *testing.T) (*Service, int64, int64) {
	t.Helper()
	pool := dbtest.NewPool(t)
	if err := database.Migrate(t.Context(), pool); err != nil {
		t.Fatal(err)
	}
	var ids [2]int64
	for i, email := range []string{"one@example.com", "two@example.com"} {
		err := pool.QueryRow(t.Context(),
			"INSERT INTO coaches (email, password_hash) VALUES ($1, '') RETURNING id", email).Scan(&ids[i])
		if err != nil {
			t.Fatal(err)
		}
	}
	return NewService(pool), ids[0], ids[1]
}

func mustSetup(t *testing.T, s *Service, coachID int64) Setup {
	t.Helper()
	setup, err := s.Setup(t.Context(), coachID)
	if err != nil {
		t.Fatal(err)
	}
	return setup
}

func check(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func names(players []Player) string {
	var out []string
	for _, p := range players {
		out = append(out, p.Name)
	}
	return strings.Join(out, " ")
}

func TestPlayersNeedATeam(t *testing.T) {
	s, coach, _ := newTestService(t)
	if err := s.SavePlayers(t.Context(), coach, nil); !errors.Is(err, ErrNoTeam) {
		t.Errorf("error = %v", err)
	}
	if setup := mustSetup(t, s, coach); setup.Team != nil || setup.HalfSeason != nil {
		t.Errorf("setup = %+v", setup)
	}
}

func TestSavePlayersKeepsReordersAndDeletes(t *testing.T) {
	s, coach, _ := newTestService(t)
	check(t, s.SaveTeam(t.Context(), coach, Team{Name: "TTC", LineupSize: 4}))
	check(t, s.SavePlayers(t.Context(), coach, []Player{{0, "Ada", 1700}, {0, " Ben ", 1600}, {0, "Cem", 1500}}))
	before := mustSetup(t, s, coach).Players
	if names(before) != "Ada Ben Cem" {
		t.Fatalf("players = %v", before)
	}

	ada, ben := before[0], before[1]
	ada.TTR = 1720
	check(t, s.SavePlayers(t.Context(), coach, []Player{ben, ada, {0, "Dana", 1400}}))
	after := mustSetup(t, s, coach).Players
	if names(after) != "Ben Ada Dana" || after[0].ID != ben.ID || after[1] != ada {
		t.Errorf("players = %v", after)
	}

	check(t, s.SavePlayers(t.Context(), coach, nil))
	if left := mustSetup(t, s, coach).Players; len(left) != 0 {
		t.Errorf("players = %v", left)
	}
}

func TestCoachCannotTouchPlayersOfAnotherTeam(t *testing.T) {
	s, one, two := newTestService(t)
	for _, coach := range []int64{one, two} {
		check(t, s.SaveTeam(t.Context(), coach, Team{Name: "TTC", LineupSize: 4}))
		check(t, s.SavePlayers(t.Context(), coach, []Player{{0, "Ada", 1700}}))
	}
	foreign := mustSetup(t, s, one).Players[0]
	foreign.Name = "Changed"
	err := s.SavePlayers(t.Context(), two, []Player{foreign})
	if _, ok := errors.AsType[InvalidError](err); !ok {
		t.Errorf("error = %v", err)
	}
	for _, coach := range []int64{one, two} {
		if got := names(mustSetup(t, s, coach).Players); got != "Ada" {
			t.Errorf("players of coach %d = %s", coach, got)
		}
	}
}

func TestSaveHalfSeasonReplacesTheOldOne(t *testing.T) {
	s, coach, _ := newTestService(t)
	check(t, s.SaveTeam(t.Context(), coach, Team{Name: "TTC", LineupSize: 4}))
	half := HalfSeason{
		Name: "Rückrunde", StartsOn: date(t, "2027-01-04"), EndsOn: date(t, "2027-01-31"),
		Weekdays:       []int32{5, 1, 5},
		BlockedPeriods: []BlockedPeriod{{"Ferien", date(t, "2027-01-08"), date(t, "2027-01-12")}},
	}
	check(t, s.SaveHalfSeason(t.Context(), coach, half))
	setup := mustSetup(t, s, coach)
	if !slices.Equal(setup.HalfSeason.Weekdays, []int32{1, 5}) || len(setup.HalfSeason.BlockedPeriods) != 1 {
		t.Errorf("half-season = %+v", setup.HalfSeason)
	}
	if got := format(setup.MatchDays); got != "2027-01-04 2027-01-15 2027-01-18 2027-01-22 2027-01-25 2027-01-29" {
		t.Errorf("match days = %s", got)
	}

	half.BlockedPeriods, half.Weekdays = nil, []int32{1}
	check(t, s.SaveHalfSeason(t.Context(), coach, half))
	if got := format(mustSetup(t, s, coach).MatchDays); got != "2027-01-04 2027-01-11 2027-01-18 2027-01-25" {
		t.Errorf("match days = %s", got)
	}
}
