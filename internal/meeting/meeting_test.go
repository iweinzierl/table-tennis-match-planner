package meeting

import (
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/iweinzierl/table-tennis-match-planner/internal/availability"
	"github.com/iweinzierl/table-tennis-match-planner/internal/database"
	"github.com/iweinzierl/table-tennis-match-planner/internal/database/dbtest"
	"github.com/iweinzierl/table-tennis-match-planner/internal/planning"
)

type fixture struct {
	*Service
	planning *planning.Service
	coaches  [2]int64
}

func check(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func expectError(t *testing.T, got, want error) {
	t.Helper()
	if !errors.Is(got, want) {
		t.Errorf("error = %v, want %v", got, want)
	}
}

func expectInvalid(t *testing.T, err error) {
	t.Helper()
	var invalid planning.InvalidError
	if !errors.As(err, &invalid) {
		t.Errorf("error = %v, want an InvalidError", err)
	}
}

func date(value string) planning.Date {
	parsed, err := time.Parse(time.DateOnly, value)
	if err != nil {
		panic(err)
	}
	return planning.Date{Time: parsed}
}

func day(value string) *planning.Date {
	d := date(value)
	return &d
}

// mondays has the match days 4, 11, 18 and 25 January.
func mondays() planning.HalfSeason {
	return planning.HalfSeason{
		Name: "Rückrunde", StartsOn: date("2027-01-04"), EndsOn: date("2027-01-31"), Weekdays: []int32{1},
	}
}

func newFixture(t *testing.T) fixture {
	t.Helper()
	pool := dbtest.NewPool(t)
	check(t, database.Migrate(t.Context(), pool))
	f := fixture{Service: NewService(pool), planning: planning.NewService(pool)}
	for i, email := range []string{"one@example.com", "two@example.com"} {
		check(t, pool.QueryRow(t.Context(),
			"INSERT INTO coaches (email, password_hash) VALUES ($1, '') RETURNING id", email).Scan(&f.coaches[i]))
	}
	return f
}

func (f fixture) setUp(t *testing.T) {
	t.Helper()
	for _, coach := range f.coaches {
		check(t, f.planning.SaveTeam(t.Context(), coach, planning.Team{Name: "TTC", LineupSize: 4}))
		check(t, f.planning.SaveHalfSeason(t.Context(), coach, mondays()))
	}
}

func (f fixture) plan(t *testing.T, coach int64) Plan {
	t.Helper()
	plan, err := f.Plan(t.Context(), coach)
	check(t, err)
	return plan
}

func (f fixture) addMatch(t *testing.T, coach int64, opponent string) Match {
	t.Helper()
	check(t, f.AddMatch(t.Context(), coach, Details{Opponent: opponent, Time: "19:30"}))
	matches := f.plan(t, coach).Matches
	return matches[len(matches)-1]
}

func TestNothingCanBePlannedWithoutHalfSeason(t *testing.T) {
	f := newFixture(t)
	coach := f.coaches[0]
	details := Details{Opponent: "SV Adler", Time: "19:30"}
	expectError(t, f.AddMatch(t.Context(), coach, details), planning.ErrNoTeam)
	check(t, f.planning.SaveTeam(t.Context(), coach, planning.Team{Name: "TTC", LineupSize: 4}))
	expectError(t, f.AddMatch(t.Context(), coach, details), availability.ErrNoHalfSeason)
	if plan := f.plan(t, coach); plan.Matches == nil || plan.Shortlist == nil {
		t.Errorf("plan = %+v, want empty lists", plan)
	}
}

func TestMatchLifecycle(t *testing.T) {
	f := newFixture(t)
	f.setUp(t)
	coach := f.coaches[0]
	match := f.addMatch(t, coach, "  SV Adler ")
	if match.Opponent != "SV Adler" || match.Date != nil {
		t.Errorf("match = %+v", match)
	}

	check(t, f.SetDate(t.Context(), coach, match.ID, day("2027-01-11")))
	changed := Details{Opponent: "SV Adler II", IsHome: true, Time: "20:00", Note: "Derby"}
	check(t, f.UpdateMatch(t.Context(), coach, match.ID, changed))
	got := f.plan(t, coach).Matches[0]
	if got.Details != changed || got.Date == nil || *got.Date != date("2027-01-11") {
		t.Errorf("match = %+v", got)
	}

	check(t, f.SetDate(t.Context(), coach, match.ID, nil))
	if got := f.plan(t, coach).Matches[0]; got.Date != nil {
		t.Errorf("date = %v, want none", got.Date)
	}
	check(t, f.DeleteMatch(t.Context(), coach, match.ID))
	expectError(t, f.DeleteMatch(t.Context(), coach, match.ID), ErrUnknownMatch)
}

func TestDetailsAreChecked(t *testing.T) {
	f := newFixture(t)
	f.setUp(t)
	for _, details := range []Details{
		{Opponent: " ", Time: "19:30"},
		{Opponent: "SV Adler", Time: ""},
		{Opponent: "SV Adler", Time: "9:30"},
		{Opponent: "SV Adler", Time: "24:00"},
		{Opponent: "SV Adler", Time: "19:30", Note: strings.Repeat("x", maxNoteLength+1)},
	} {
		expectInvalid(t, f.AddMatch(t.Context(), f.coaches[0], details))
	}
}

func TestNumberOfMatchesIsLimited(t *testing.T) {
	f := newFixture(t)
	f.setUp(t)
	for range maxMatches {
		check(t, f.AddMatch(t.Context(), f.coaches[0], Details{Opponent: "SV Adler", Time: "19:30"}))
	}
	expectInvalid(t, f.AddMatch(t.Context(), f.coaches[0], Details{Opponent: "SV Adler", Time: "19:30"}))
}

func TestOnlyOneMatchPerDay(t *testing.T) {
	f := newFixture(t)
	f.setUp(t)
	coach := f.coaches[0]
	first, second := f.addMatch(t, coach, "SV Adler"), f.addMatch(t, coach, "TTC Linden")
	check(t, f.SetDate(t.Context(), coach, first.ID, day("2027-01-11")))
	check(t, f.SetDate(t.Context(), coach, first.ID, day("2027-01-11")))
	expectError(t, f.SetDate(t.Context(), coach, second.ID, day("2027-01-11")), ErrDateTaken)
	expectInvalid(t, f.SetDate(t.Context(), coach, second.ID, day("2027-01-12")))

	// Another team can play on the same day.
	other := f.addMatch(t, f.coaches[1], "SV Adler")
	check(t, f.SetDate(t.Context(), f.coaches[1], other.ID, day("2027-01-11")))
}

func TestMatchesOfOtherCoachesAreProtected(t *testing.T) {
	f := newFixture(t)
	f.setUp(t)
	match := f.addMatch(t, f.coaches[0], "SV Adler")
	intruder := f.coaches[1]
	expectError(t, f.UpdateMatch(t.Context(), intruder, match.ID, match.Details), ErrUnknownMatch)
	expectError(t, f.SetDate(t.Context(), intruder, match.ID, day("2027-01-11")), ErrUnknownMatch)
	expectError(t, f.DeleteMatch(t.Context(), intruder, match.ID), ErrUnknownMatch)
	if matches := f.plan(t, intruder).Matches; len(matches) != 0 {
		t.Errorf("matches = %+v", matches)
	}
}

func TestAgreedDateSurvivesChangedHalfSeason(t *testing.T) {
	f := newFixture(t)
	f.setUp(t)
	coach := f.coaches[0]
	match := f.addMatch(t, coach, "SV Adler")
	check(t, f.SetDate(t.Context(), coach, match.ID, day("2027-01-11")))
	half := mondays()
	half.Weekdays = []int32{2}
	check(t, f.planning.SaveHalfSeason(t.Context(), coach, half))
	if got := f.plan(t, coach).Matches[0]; got.Date == nil {
		t.Error("the agreed date was lost")
	}
}

func TestShortlist(t *testing.T) {
	f := newFixture(t)
	f.setUp(t)
	coach := f.coaches[0]
	for _, d := range []string{"2027-01-18", "2027-01-04", "2027-01-18"} {
		check(t, f.SetShortlisted(t.Context(), coach, date(d), true))
	}
	expectInvalid(t, f.SetShortlisted(t.Context(), coach, date("2027-01-05"), true))
	if got := f.plan(t, coach).Shortlist; len(got) != 2 || got[0] != date("2027-01-04") {
		t.Errorf("shortlist = %v", got)
	}
	check(t, f.SetShortlisted(t.Context(), coach, date("2027-01-04"), false))
	if got := f.plan(t, coach).Shortlist; len(got) != 1 || got[0] != date("2027-01-18") {
		t.Errorf("shortlist = %v", got)
	}
	if got := f.plan(t, f.coaches[1]).Shortlist; len(got) != 0 {
		t.Errorf("shortlist of the other coach = %v", got)
	}
}
