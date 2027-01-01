package availability

import (
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/iweinzierl/table-tennis-match-planner/internal/database"
	"github.com/iweinzierl/table-tennis-match-planner/internal/database/dbtest"
	"github.com/iweinzierl/table-tennis-match-planner/internal/planning"
)

type fixture struct {
	*Service
	planning *planning.Service
	// Two coaches, each with a team of two players.
	coaches [2]int64
}

func check(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func date(value string) planning.Date {
	parsed, err := time.Parse(time.DateOnly, value)
	if err != nil {
		panic(err)
	}
	return planning.Date{Time: parsed}
}

func dates(values ...string) []planning.Date {
	var out []planning.Date
	for _, v := range values {
		out = append(out, date(v))
	}
	return out
}

func format(days []planning.Date) string {
	var out []string
	for _, d := range days {
		out = append(out, d.Format(time.DateOnly))
	}
	return strings.Join(out, " ")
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
		check(t, f.planning.SaveTeam(t.Context(), f.coaches[i], planning.Team{Name: "TTC", LineupSize: 4}))
		check(t, f.planning.SavePlayers(t.Context(), f.coaches[i],
			[]planning.Player{{Name: "Ada", TTR: 1700}, {Name: "Ben", TTR: 1600}}))
		check(t, f.planning.SaveHalfSeason(t.Context(), f.coaches[i], mondays()))
	}
	return f
}

func (f fixture) players(t *testing.T, coach int64) []PlayerStatus {
	t.Helper()
	overview, err := f.Overview(t.Context(), coach)
	check(t, err)
	return overview.Players
}

func (f fixture) link(t *testing.T, coach, player int64) string {
	t.Helper()
	token, err := f.CreateLink(t.Context(), coach, player)
	check(t, err)
	return token
}

func TestPlayerAnswersThroughLink(t *testing.T) {
	f := newFixture(t)
	coach := f.coaches[0]
	ada := f.players(t, coach)[0]
	if ada.HasLink || ada.Response != nil {
		t.Fatalf("new player = %+v", ada)
	}
	token := f.link(t, coach, ada.ID)

	sheet, err := f.Sheet(t.Context(), token)
	check(t, err)
	if sheet.PlayerName != "Ada" || sheet.Response != nil || len(sheet.MatchDays) != 4 {
		t.Errorf("sheet = %+v", sheet)
	}

	// 5 January is no match day, and a day may be sent twice.
	check(t, f.AnswerAsPlayer(t.Context(), token, Answer{
		Note: " ab 20 Uhr ", Unavailable: dates("2027-01-18", "2027-01-04", "2027-01-05", "2027-01-18"),
	}))
	players := f.players(t, coach)
	got := players[0].Response
	if got == nil || got.EnteredBy != "player" || got.Note != "ab 20 Uhr" || got.Outdated ||
		format(got.Unavailable) != "2027-01-04 2027-01-18" {
		t.Errorf("response = %+v", got)
	}
	if !players[0].HasLink || players[1].Response != nil {
		t.Errorf("players = %+v", players)
	}

	// An answer without dates is different from no answer.
	check(t, f.AnswerAsPlayer(t.Context(), token, Answer{}))
	if got := f.players(t, coach)[0].Response; got == nil || len(got.Unavailable) != 0 || got.Note != "" {
		t.Errorf("response = %+v", got)
	}
}

func TestCoachAnswersForPlayer(t *testing.T) {
	f := newFixture(t)
	coach := f.coaches[0]
	ben := f.players(t, coach)[1]
	check(t, f.AnswerAsCoach(t.Context(), coach, ben.ID, Answer{Unavailable: dates("2027-01-11")}))
	got := f.players(t, coach)[1].Response
	if got == nil || got.EnteredBy != "coach" || format(got.Unavailable) != "2027-01-11" {
		t.Errorf("response = %+v", got)
	}
}

func TestAccessIsLimited(t *testing.T) {
	f := newFixture(t)
	one, two := f.coaches[0], f.coaches[1]
	players := f.players(t, one)
	ada, ben := players[0], players[1]
	token := f.link(t, one, ada.ID)
	answer := Answer{Unavailable: dates("2027-01-04")}

	for _, unknown := range []string{"", "wrong", strings.ToLower(token)} {
		if _, err := f.Sheet(t.Context(), unknown); !errors.Is(err, ErrUnknownPlayer) {
			t.Errorf("read with token %q: error = %v", unknown, err)
		}
		if err := f.AnswerAsPlayer(t.Context(), unknown, answer); !errors.Is(err, ErrUnknownPlayer) {
			t.Errorf("write with token %q: error = %v", unknown, err)
		}
	}
	if err := f.AnswerAsCoach(t.Context(), two, ada.ID, answer); !errors.Is(err, ErrUnknownPlayer) {
		t.Errorf("foreign coach writes: error = %v", err)
	}
	if _, err := f.CreateLink(t.Context(), two, ada.ID); !errors.Is(err, ErrUnknownPlayer) {
		t.Errorf("foreign coach creates link: error = %v", err)
	}

	// Ada's link changes Ada only.
	check(t, f.AnswerAsPlayer(t.Context(), token, answer))
	for _, p := range append(f.players(t, two), f.players(t, one)[1]) {
		if p.Response != nil {
			t.Errorf("%+v got a response", p)
		}
	}
	if ben.Response != nil {
		t.Error("Ben got a response")
	}
}

func TestLinkStopsWorking(t *testing.T) {
	f := newFixture(t)
	coach := f.coaches[0]
	ada := f.players(t, coach)[0]
	first := f.link(t, coach, ada.ID)
	second := f.link(t, coach, ada.ID)
	if _, err := f.Sheet(t.Context(), first); !errors.Is(err, ErrUnknownPlayer) {
		t.Errorf("replaced link: error = %v", err)
	}
	_, err := f.Sheet(t.Context(), second)
	check(t, err)

	check(t, f.planning.SavePlayers(t.Context(), coach, nil))
	if _, err := f.Sheet(t.Context(), second); !errors.Is(err, ErrUnknownPlayer) {
		t.Errorf("link of removed player: error = %v", err)
	}
}

func TestChangedHalfSeason(t *testing.T) {
	f := newFixture(t)
	coach := f.coaches[0]
	ada := f.players(t, coach)[0]
	answer := Answer{Unavailable: dates("2027-01-04", "2027-01-11")}
	check(t, f.AnswerAsCoach(t.Context(), coach, ada.ID, answer))

	save := func(change func(*planning.HalfSeason)) *Response {
		t.Helper()
		half := mondays()
		change(&half)
		check(t, f.planning.SaveHalfSeason(t.Context(), coach, half))
		return f.players(t, coach)[0].Response
	}

	got := save(func(h *planning.HalfSeason) { h.StartsOn = date("2027-01-05") })
	if got.Outdated || format(got.Unavailable) != "2027-01-11" {
		t.Errorf("fewer match days: response = %+v", got)
	}
	got = save(func(h *planning.HalfSeason) { h.Weekdays = []int32{1, 5} })
	if !got.Outdated || format(got.Unavailable) != "2027-01-04 2027-01-11" {
		t.Errorf("more match days: response = %+v", got)
	}
	check(t, f.AnswerAsCoach(t.Context(), coach, ada.ID, answer))
	if got := f.players(t, coach)[0].Response; got.Outdated {
		t.Errorf("new answer: response = %+v", got)
	}
}

func TestAnswerIsRejected(t *testing.T) {
	f := newFixture(t)
	coach := f.coaches[0]
	ada := f.players(t, coach)[0]
	err := f.AnswerAsCoach(t.Context(), coach, ada.ID, Answer{Note: strings.Repeat("x", maxNoteLength+1)})
	if _, ok := errors.AsType[planning.InvalidError](err); !ok {
		t.Errorf("long note: error = %v", err)
	}
	if _, err := f.pool.Exec(t.Context(), "DELETE FROM half_seasons"); err != nil {
		t.Fatal(err)
	}
	if err := f.AnswerAsCoach(t.Context(), coach, ada.ID, Answer{}); !errors.Is(err, ErrNoHalfSeason) {
		t.Errorf("no half-season: error = %v", err)
	}
	if players := f.players(t, coach); len(players) != 2 {
		t.Errorf("players = %+v", players)
	}
}

func TestOverviewWithoutTeam(t *testing.T) {
	f := newFixture(t)
	overview, err := f.Overview(t.Context(), 0)
	check(t, err)
	if overview.HalfSeason != nil || overview.Players == nil || overview.MatchDays == nil {
		t.Errorf("overview = %+v", overview)
	}
}
