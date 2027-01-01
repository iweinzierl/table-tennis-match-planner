package server

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"

	"github.com/iweinzierl/table-tennis-match-planner/internal/account"
	"github.com/iweinzierl/table-tennis-match-planner/internal/availability"
	"github.com/iweinzierl/table-tennis-match-planner/internal/meeting"
	"github.com/iweinzierl/table-tennis-match-planner/internal/planning"
)

const (
	// Browsers accept the __Host- prefix only for secure cookies of exactly
	// this host. They treat http://localhost as secure, too.
	sessionCookie = "__Host-spinplan"
	maxBodyBytes  = 64 << 10
)

type api struct {
	accounts     *account.Service
	planning     *planning.Service
	availability *availability.Service
	meeting      *meeting.Service
}

func (a *api) register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/session", a.getSession)
	mux.HandleFunc("POST /api/session", a.login)
	mux.HandleFunc("DELETE /api/session", a.logout)

	mux.HandleFunc("GET /api/setup", a.asCoach(a.getSetup))
	mux.HandleFunc("PUT /api/setup/team", a.asCoach(saveSetup(a, a.planning.SaveTeam)))
	mux.HandleFunc("PUT /api/setup/players", a.asCoach(saveSetup(a, a.planning.SavePlayers)))
	mux.HandleFunc("PUT /api/setup/half-season", a.asCoach(saveSetup(a, a.planning.SaveHalfSeason)))

	mux.HandleFunc("GET /api/strength", a.asCoach(a.getStrength))
	mux.HandleFunc("GET /api/availability", a.asCoach(a.getOverview))
	mux.HandleFunc("PUT /api/availability/{player}", a.asCoach(a.answerAsCoach))
	mux.HandleFunc("POST /api/availability/{player}/link", a.asCoach(a.createLink))

	mux.HandleFunc("POST /api/matches", a.asCoach(a.addMatch))
	mux.HandleFunc("PUT /api/matches/{match}", a.asCoach(changeMatch(a, a.meeting.UpdateMatch)))
	mux.HandleFunc("DELETE /api/matches/{match}", a.asCoach(a.deleteMatch))
	mux.HandleFunc("PUT /api/matches/{match}/date", a.asCoach(changeMatch(a, a.meeting.SetDate)))
	mux.HandleFunc("PUT /api/shortlist/{day}", a.asCoach(a.setShortlisted(true)))
	mux.HandleFunc("DELETE /api/shortlist/{day}", a.asCoach(a.setShortlisted(false)))

	// Players have no account. The token of their link identifies them.
	mux.HandleFunc("GET /api/sheet", a.asPlayer(a.getSheet))
	mux.HandleFunc("PUT /api/sheet", a.asPlayer(a.answerAsPlayer))
}

// getSession answers 200 without a session as well, because being logged out
// is a normal state when the app starts.
func (a *api) getSession(w http.ResponseWriter, r *http.Request) {
	coach, err := a.authenticate(r)
	if errors.Is(err, account.ErrNoSession) {
		writeJSON(w, http.StatusOK, map[string]any{"email": nil})
		return
	}
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"email": coach.Email})
}

func (a *api) login(w http.ResponseWriter, r *http.Request) {
	var credentials struct{ Email, Password string }
	if err := readJSON(w, r, &credentials); err != nil {
		writeError(w, r, err)
		return
	}
	token, err := a.accounts.Login(r.Context(), credentials.Email, credentials.Password)
	if err != nil {
		writeError(w, r, err)
		return
	}
	setSessionCookie(w, token, int(account.SessionDuration.Seconds()))
	w.WriteHeader(http.StatusNoContent)
}

func (a *api) logout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie(sessionCookie); err == nil {
		if err := a.accounts.Logout(r.Context(), cookie.Value); err != nil {
			writeError(w, r, err)
			return
		}
	}
	setSessionCookie(w, "", -1)
	w.WriteHeader(http.StatusNoContent)
}

func setSessionCookie(w http.ResponseWriter, value string, maxAge int) {
	http.SetCookie(w, &http.Cookie{
		Name: sessionCookie, Value: value, Path: "/", MaxAge: maxAge,
		Secure: true, HttpOnly: true, SameSite: http.SameSiteLaxMode,
	})
}

func (a *api) authenticate(r *http.Request) (account.Coach, error) {
	cookie, err := r.Cookie(sessionCookie)
	if err != nil {
		return account.Coach{}, account.ErrNoSession
	}
	return a.accounts.Authenticate(r.Context(), cookie.Value)
}

// asCoach runs action for the logged-in coach and answers with its result.
func (a *api) asCoach(
	action func(w http.ResponseWriter, r *http.Request, coachID int64) (any, error),
) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		coach, err := a.authenticate(r)
		if err != nil {
			writeError(w, r, err)
			return
		}
		result, err := action(w, r, coach.ID)
		if err != nil {
			writeError(w, r, err)
			return
		}
		writeJSON(w, http.StatusOK, result)
	}
}

func (a *api) getSetup(_ http.ResponseWriter, r *http.Request, coachID int64) (any, error) {
	return a.planning.Setup(r.Context(), coachID)
}

// saveSetup returns an action that stores one section of the setup.
func saveSetup[T any](
	a *api, store func(ctx context.Context, coachID int64, input T) error,
) func(http.ResponseWriter, *http.Request, int64) (any, error) {
	return func(w http.ResponseWriter, r *http.Request, coachID int64) (any, error) {
		var input T
		if err := readJSON(w, r, &input); err != nil {
			return nil, err
		}
		if err := store(r.Context(), coachID, input); err != nil {
			return nil, err
		}
		return a.getSetup(w, r, coachID)
	}
}

type malformedError struct{ cause error }

func (e malformedError) Error() string { return "malformed request: " + e.cause.Error() }

func readJSON(w http.ResponseWriter, r *http.Request, target any) error {
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBodyBytes)).Decode(target); err != nil {
		return malformedError{err}
	}
	return nil
}

func writeError(w http.ResponseWriter, r *http.Request, err error) {
	var invalid planning.InvalidError
	var malformed malformedError
	status, code := http.StatusInternalServerError, "internal"
	switch {
	case errors.As(err, &malformed):
		status, code = http.StatusBadRequest, "malformed"
	case errors.As(err, &invalid):
		status, code = http.StatusUnprocessableEntity, "invalid"
	case errors.Is(err, planning.ErrNoTeam):
		status, code = http.StatusConflict, "no_team"
	case errors.Is(err, availability.ErrNoHalfSeason):
		status, code = http.StatusConflict, "no_half_season"
	case errors.Is(err, availability.ErrUnknownPlayer):
		status, code = http.StatusNotFound, "unknown_player"
	case errors.Is(err, meeting.ErrUnknownMatch):
		status, code = http.StatusNotFound, "unknown_match"
	case errors.Is(err, meeting.ErrDateTaken):
		status, code = http.StatusConflict, "date_taken"
	case errors.Is(err, account.ErrNoSession):
		status, code = http.StatusUnauthorized, "no_session"
	case errors.Is(err, account.ErrInvalidCredentials):
		status, code = http.StatusUnauthorized, "invalid_credentials"
	case errors.Is(err, account.ErrTooManyAttempts):
		status, code = http.StatusTooManyRequests, "too_many_attempts"
	default:
		slog.ErrorContext(r.Context(), "request failed", "method", r.Method, "path", r.URL.Path, "error", err)
	}
	body := map[string]string{"error": code}
	if code == "invalid" {
		body["detail"] = invalid.Reason
	}
	writeJSON(w, status, body)
}
