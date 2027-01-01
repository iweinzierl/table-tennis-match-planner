package server

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/iweinzierl/table-tennis-match-planner/internal/account"
	"github.com/iweinzierl/table-tennis-match-planner/internal/availability"
	"github.com/iweinzierl/table-tennis-match-planner/internal/database"
	"github.com/iweinzierl/table-tennis-match-planner/internal/database/dbtest"
	"github.com/iweinzierl/table-tennis-match-planner/internal/meeting"
	"github.com/iweinzierl/table-tennis-match-planner/internal/planning"
)

// client calls the API like a browser that keeps its session cookie.
type client struct {
	t       *testing.T
	handler http.Handler
	cookie  *http.Cookie
}

func newClient(t *testing.T) *client {
	t.Helper()
	pool := dbtest.NewPool(t)
	if err := database.Migrate(t.Context(), pool); err != nil {
		t.Fatal(err)
	}
	accounts := account.NewService(pool)
	if err := accounts.SetPassword(t.Context(), "coach@example.com", "correct horse battery"); err != nil {
		t.Fatal(err)
	}
	return &client{t: t, handler: New(Dependencies{
		DB: pool, Accounts: accounts, Planning: planning.NewService(pool),
		Availability: availability.NewService(pool), Meeting: meeting.NewService(pool), Frontend: frontend,
	})}
}

func (c *client) send(method, target, body string, header ...string) *httptest.ResponseRecorder {
	c.t.Helper()
	req := httptest.NewRequest(method, target, strings.NewReader(body))
	for i := 0; i+1 < len(header); i += 2 {
		req.Header.Set(header[i], header[i+1])
	}
	if c.cookie != nil {
		req.AddCookie(c.cookie)
	}
	rec := httptest.NewRecorder()
	c.handler.ServeHTTP(rec, req)
	for _, cookie := range rec.Result().Cookies() {
		c.cookie = cookie
	}
	return rec
}

func (c *client) expect(status int, content, method, target, body string) {
	c.t.Helper()
	rec := c.send(method, target, body)
	if rec.Code != status || !strings.Contains(rec.Body.String(), content) {
		c.t.Errorf("%s %s: got %d %s, want %d containing %q", method, target, rec.Code, rec.Body, status, content)
	}
}

func (c *client) login() {
	c.t.Helper()
	c.expect(204, "", "POST", "/api/session", `{"email":"coach@example.com","password":"correct horse battery"}`)
}

func TestSessionLifecycle(t *testing.T) {
	c := newClient(t)
	c.expect(200, `{"email":null}`, "GET", "/api/session", "")
	c.expect(401, "invalid_credentials", "POST", "/api/session", `{"email":"coach@example.com","password":"x"}`)
	c.login()
	if !c.cookie.HttpOnly || !c.cookie.Secure || c.cookie.SameSite != http.SameSiteLaxMode {
		t.Errorf("cookie = %+v", c.cookie)
	}
	c.expect(200, "coach@example.com", "GET", "/api/session", "")

	session := c.cookie
	c.expect(204, "", "DELETE", "/api/session", "")
	if c.cookie.MaxAge >= 0 {
		t.Error("the cookie was not removed")
	}
	c.cookie = session
	c.expect(401, "no_session", "GET", "/api/setup", "")
}

func TestSetupRequiresLogin(t *testing.T) {
	c := newClient(t)
	c.expect(401, "no_session", "GET", "/api/setup", "")
	for _, section := range []string{"team", "players", "half-season"} {
		c.expect(401, "no_session", "PUT", "/api/setup/"+section, "{}")
	}
}

func TestSetupIsSavedSectionBySection(t *testing.T) {
	c := newClient(t)
	c.login()
	c.expect(200, `{"team":null,"players":[],"halfSeason":null,"matchDays":[]}`, "GET", "/api/setup", "")
	c.expect(409, "no_team", "PUT", "/api/setup/players", "[]")
	c.expect(200, `"name":"TTC"`, "PUT", "/api/setup/team", `{"name":"TTC","league":"","lineupSize":4}`)
	c.expect(200, `"ttr":1700`, "PUT", "/api/setup/players", `[{"name":"Ada","ttr":1700}]`)
	c.expect(200, `"matchDays":["2027-01-04"]`, "PUT", "/api/setup/half-season",
		`{"name":"Rückrunde","startsOn":"2027-01-04","endsOn":"2027-01-10","weekdays":[1],"blockedPeriods":[]}`)

	c.expect(422, "team name is missing", "PUT", "/api/setup/team", `{"name":"","lineupSize":4}`)
	c.expect(400, "malformed", "PUT", "/api/setup/team", "{")
	c.expect(400, "malformed", "PUT", "/api/setup/team", `{"name":"`+strings.Repeat("x", maxBodyBytes)+`"}`)
	c.expect(200, `"name":"TTC"`, "GET", "/api/setup", "")
}

func TestOtherWebsitesCannotWrite(t *testing.T) {
	c := newClient(t)
	c.login()
	rec := c.send("PUT", "/api/setup/team", `{"name":"TTC","lineupSize":4}`, "Sec-Fetch-Site", "cross-site")
	if rec.Code != http.StatusForbidden {
		t.Errorf("status = %d", rec.Code)
	}
	c.expect(200, `"team":null`, "GET", "/api/setup", "")
}

func TestCoachPlansMatches(t *testing.T) {
	c := newClient(t)
	match := `{"opponent":"SV Adler","isHome":true,"time":"19:30","note":""}`
	c.expect(401, "no_session", "POST", "/api/matches", match)
	c.expect(401, "no_session", "PUT", "/api/matches/1", match)
	c.expect(401, "no_session", "DELETE", "/api/matches/1", "")
	c.expect(401, "no_session", "PUT", "/api/matches/1/date", "null")
	c.expect(401, "no_session", "PUT", "/api/shortlist/2027-01-04", "")
	c.expect(401, "no_session", "DELETE", "/api/shortlist/2027-01-04", "")

	c.login()
	c.expect(200, "", "PUT", "/api/setup/team", `{"name":"TTC","lineupSize":4}`)
	c.expect(409, "no_half_season", "POST", "/api/matches", match)
	c.expect(200, "", "PUT", "/api/setup/half-season",
		`{"name":"Rückrunde","startsOn":"2027-01-04","endsOn":"2027-01-10","weekdays":[1]}`)
	c.expect(422, "invalid", "POST", "/api/matches", `{"opponent":"SV Adler"}`)
	c.expect(200, `"opponent":"SV Adler"`, "POST", "/api/matches", match)
	c.expect(200, "", "POST", "/api/matches", match)
	var plan meeting.Plan
	if err := json.Unmarshal(c.send("GET", "/api/strength", "").Body.Bytes(), &plan); err != nil {
		t.Fatal(err)
	}
	first := fmt.Sprintf("/api/matches/%d", plan.Matches[0].ID)
	second := fmt.Sprintf("/api/matches/%d", plan.Matches[1].ID)

	c.expect(200, `"date":"2027-01-04"`, "PUT", first+"/date", `"2027-01-04"`)
	c.expect(409, "date_taken", "PUT", second+"/date", `"2027-01-04"`)
	c.expect(400, "malformed", "PUT", second+"/date", `"soon"`)
	c.expect(200, `"note":"Derby"`, "PUT", second, `{"opponent":"TTC Linden","time":"20:00","note":"Derby"}`)
	c.expect(200, "", "DELETE", second, "")
	c.expect(404, "unknown_match", "DELETE", second, "")
	c.expect(404, "unknown_match", "DELETE", "/api/matches/x", "")

	c.expect(200, `"shortlist":["2027-01-04"]`, "PUT", "/api/shortlist/2027-01-04", "")
	c.expect(422, "invalid", "PUT", "/api/shortlist/2027-01-05", "")
	c.expect(400, "malformed", "PUT", "/api/shortlist/monday", "")
	c.expect(200, `"shortlist":["2027-01-04"]`, "GET", "/api/strength", "")
	c.expect(200, `"shortlist":[]`, "DELETE", "/api/shortlist/2027-01-04", "")
}

func TestPlayerUsesLinkWithoutLogin(t *testing.T) {
	c := newClient(t)
	c.expect(401, "no_session", "GET", "/api/availability", "")
	c.expect(401, "no_session", "PUT", "/api/availability/1", "{}")
	c.expect(401, "no_session", "GET", "/api/strength", "")
	c.expect(401, "no_session", "POST", "/api/availability/1/link", "")
	c.expect(404, "unknown_player", "GET", "/api/sheet", "")

	c.login()
	c.expect(200, "", "PUT", "/api/setup/team", `{"name":"TTC","lineupSize":4}`)
	c.expect(200, "", "PUT", "/api/setup/players", `[{"name":"Ada","ttr":1700},{"name":"Ben","ttr":1600}]`)
	c.expect(200, "", "PUT", "/api/setup/half-season",
		`{"name":"Rückrunde","startsOn":"2027-01-04","endsOn":"2027-01-10","weekdays":[1]}`)
	var overview struct{ Players []struct{ ID int64 } }
	if err := json.Unmarshal(c.send("GET", "/api/availability", "").Body.Bytes(), &overview); err != nil {
		t.Fatal(err)
	}
	player := fmt.Sprintf("/api/availability/%d", overview.Players[0].ID)
	c.expect(404, "unknown_player", "POST", "/api/availability/x/link", "")
	c.expect(200, `"enteredBy":"coach"`, "PUT", player, `{"unavailable":[]}`)
	c.expect(200, `"ranking":[{"date":"2027-01-04","strength":null,`, "GET", "/api/strength", "")
	var link struct{ Token string }
	if err := json.Unmarshal(c.send("POST", player+"/link", "").Body.Bytes(), &link); err != nil {
		t.Fatal(err)
	}

	c.cookie = nil
	rec := c.send("PUT", "/api/sheet", `{"unavailable":["2027-01-04"]}`, "Authorization", "Bearer "+link.Token)
	body := rec.Body.String()
	if rec.Code != http.StatusOK || !strings.Contains(body, `"unavailable":["2027-01-04"]`) {
		t.Errorf("got %d %s", rec.Code, body)
	}
	if strings.Contains(body, "Ben") || strings.Contains(body, "ttr") {
		t.Errorf("the sheet exposes other data: %s", body)
	}
}
