package server

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/iweinzierl/table-tennis-match-planner/internal/availability"
	"github.com/iweinzierl/table-tennis-match-planner/internal/meeting"
	"github.com/iweinzierl/table-tennis-match-planner/internal/strength"
)

func (a *api) getOverview(_ http.ResponseWriter, r *http.Request, coachID int64) (any, error) {
	return a.availability.Overview(r.Context(), coachID)
}

// getStrength answers with the overview, its match days, strongest first, and
// what the coach has planned on them.
func (a *api) getStrength(_ http.ResponseWriter, r *http.Request, coachID int64) (any, error) {
	overview, err := a.availability.Overview(r.Context(), coachID)
	if err != nil {
		return nil, err
	}
	plan, err := a.meeting.Plan(r.Context(), coachID)
	if err != nil {
		return nil, err
	}
	return struct {
		availability.Overview
		meeting.Plan
		Ranking []strength.Day `json:"ranking"`
	}{overview, plan, strength.Rank(overview)}, nil
}

func (a *api) answerAsCoach(w http.ResponseWriter, r *http.Request, coachID int64) (any, error) {
	playerID, err := pathPlayer(r)
	if err != nil {
		return nil, err
	}
	var answer availability.Answer
	if err := readJSON(w, r, &answer); err != nil {
		return nil, err
	}
	if err := a.availability.AnswerAsCoach(r.Context(), coachID, playerID, answer); err != nil {
		return nil, err
	}
	return a.getOverview(w, r, coachID)
}

func (a *api) createLink(_ http.ResponseWriter, r *http.Request, coachID int64) (any, error) {
	playerID, err := pathPlayer(r)
	if err != nil {
		return nil, err
	}
	token, err := a.availability.CreateLink(r.Context(), coachID, playerID)
	if err != nil {
		return nil, err
	}
	return map[string]string{"token": token}, nil
}

func pathPlayer(r *http.Request) (int64, error) {
	id, err := strconv.ParseInt(r.PathValue("player"), 10, 64)
	if err != nil {
		return 0, availability.ErrUnknownPlayer
	}
	return id, nil
}

// asPlayer runs action with the token of a personal link. Browsers send it in
// a header, because URLs end up in logs.
func (a *api) asPlayer(
	action func(w http.ResponseWriter, r *http.Request, token string) (any, error),
) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		token, _ := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		result, err := action(w, r, token)
		if err != nil {
			writeError(w, r, err)
			return
		}
		writeJSON(w, http.StatusOK, result)
	}
}

func (a *api) getSheet(_ http.ResponseWriter, r *http.Request, token string) (any, error) {
	return a.availability.Sheet(r.Context(), token)
}

func (a *api) answerAsPlayer(w http.ResponseWriter, r *http.Request, token string) (any, error) {
	var answer availability.Answer
	if err := readJSON(w, r, &answer); err != nil {
		return nil, err
	}
	if err := a.availability.AnswerAsPlayer(r.Context(), token, answer); err != nil {
		return nil, err
	}
	return a.getSheet(w, r, token)
}
