package server

import (
	"context"
	"net/http"
	"strconv"

	"github.com/iweinzierl/table-tennis-match-planner/internal/meeting"
	"github.com/iweinzierl/table-tennis-match-planner/internal/planning"
)

func (a *api) getPlan(r *http.Request, coachID int64) (any, error) {
	return a.meeting.Plan(r.Context(), coachID)
}

func (a *api) addMatch(w http.ResponseWriter, r *http.Request, coachID int64) (any, error) {
	var details meeting.Details
	if err := readJSON(w, r, &details); err != nil {
		return nil, err
	}
	if err := a.meeting.AddMatch(r.Context(), coachID, details); err != nil {
		return nil, err
	}
	return a.getPlan(r, coachID)
}

// changeMatch returns an action that applies its input to one match.
func changeMatch[T any](
	a *api, change func(ctx context.Context, coachID, matchID int64, input T) error,
) func(http.ResponseWriter, *http.Request, int64) (any, error) {
	return func(w http.ResponseWriter, r *http.Request, coachID int64) (any, error) {
		matchID, err := pathMatch(r)
		if err != nil {
			return nil, err
		}
		var input T
		if err := readJSON(w, r, &input); err != nil {
			return nil, err
		}
		if err := change(r.Context(), coachID, matchID, input); err != nil {
			return nil, err
		}
		return a.getPlan(r, coachID)
	}
}

func (a *api) deleteMatch(_ http.ResponseWriter, r *http.Request, coachID int64) (any, error) {
	matchID, err := pathMatch(r)
	if err != nil {
		return nil, err
	}
	if err := a.meeting.DeleteMatch(r.Context(), coachID, matchID); err != nil {
		return nil, err
	}
	return a.getPlan(r, coachID)
}

func (a *api) setShortlisted(shortlisted bool) func(http.ResponseWriter, *http.Request, int64) (any, error) {
	return func(_ http.ResponseWriter, r *http.Request, coachID int64) (any, error) {
		var day planning.Date
		if err := day.UnmarshalText([]byte(r.PathValue("day"))); err != nil {
			return nil, malformedError{err}
		}
		if err := a.meeting.SetShortlisted(r.Context(), coachID, day, shortlisted); err != nil {
			return nil, err
		}
		return a.getPlan(r, coachID)
	}
}

func pathMatch(r *http.Request) (int64, error) {
	id, err := strconv.ParseInt(r.PathValue("match"), 10, 64)
	if err != nil {
		return 0, meeting.ErrUnknownMatch
	}
	return id, nil
}
