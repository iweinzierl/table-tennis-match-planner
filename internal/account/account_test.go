package account

import (
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/iweinzierl/table-tennis-match-planner/internal/database"
	"github.com/iweinzierl/table-tennis-match-planner/internal/database/dbtest"
)

const (
	email    = "coach@example.com"
	password = "correct horse battery"
)

func newTestService(t *testing.T) *Service {
	t.Helper()
	pool := dbtest.NewPool(t)
	if err := database.Migrate(t.Context(), pool); err != nil {
		t.Fatal(err)
	}
	service := NewService(pool)
	if err := service.SetPassword(t.Context(), email, password); err != nil {
		t.Fatal(err)
	}
	return service
}

func TestLoginAndLogout(t *testing.T) {
	s := newTestService(t)
	token, err := s.Login(t.Context(), " Coach@Example.com ", password)
	if err != nil {
		t.Fatal(err)
	}
	coach, err := s.Authenticate(t.Context(), token)
	if err != nil || coach.Email != email {
		t.Fatalf("coach = %+v, error = %v", coach, err)
	}
	if err := s.Logout(t.Context(), token); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Authenticate(t.Context(), token); !errors.Is(err, ErrNoSession) {
		t.Errorf("after logout: error = %v", err)
	}
}

func TestLoginRejectsWrongCredentials(t *testing.T) {
	s := newTestService(t)
	for _, c := range [][2]string{{email, "wrong"}, {"nobody@example.com", password}, {email, ""}} {
		if _, err := s.Login(t.Context(), c[0], c[1]); !errors.Is(err, ErrInvalidCredentials) {
			t.Errorf("login as %q: error = %v", c[0], err)
		}
	}
}

func TestLoginStopsGuessing(t *testing.T) {
	s := newTestService(t)
	for range maxAttempts {
		if _, err := s.Login(t.Context(), email, "wrong"); !errors.Is(err, ErrInvalidCredentials) {
			t.Fatal(err)
		}
	}
	if _, err := s.Login(t.Context(), email, password); !errors.Is(err, ErrTooManyAttempts) {
		t.Errorf("error = %v", err)
	}
}

func TestLimiterStartsOverAfterWindow(t *testing.T) {
	var l attemptLimiter
	now := time.Now()
	for range maxAttempts {
		if !l.allow("a", now) {
			t.Fatal("blocked too early")
		}
	}
	if l.allow("a", now) || !l.allow("b", now) {
		t.Error("the limit must apply to one email only")
	}
	if !l.allow("a", now.Add(attemptWindow)) {
		t.Error("still blocked in the next window")
	}
}

func TestExpiredSessionIsRejected(t *testing.T) {
	s := newTestService(t)
	token, err := s.Login(t.Context(), email, password)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.pool.Exec(t.Context(), "UPDATE coach_sessions SET expires_at = now()"); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Authenticate(t.Context(), token); !errors.Is(err, ErrNoSession) {
		t.Errorf("error = %v", err)
	}
}

func TestNewPasswordReplacesOldOneAndEndsSessions(t *testing.T) {
	s := newTestService(t)
	token, err := s.Login(t.Context(), email, password)
	if err != nil {
		t.Fatal(err)
	}
	if err := s.SetPassword(t.Context(), "COACH@example.com", "another long password"); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Authenticate(t.Context(), token); !errors.Is(err, ErrNoSession) {
		t.Errorf("old session: error = %v", err)
	}
	if _, err := s.Login(t.Context(), email, password); !errors.Is(err, ErrInvalidCredentials) {
		t.Errorf("old password: error = %v", err)
	}
	if _, err := s.Login(t.Context(), email, "another long password"); err != nil {
		t.Errorf("new password: error = %v", err)
	}
}

func TestSetPasswordRejectsBadInput(t *testing.T) {
	s := newTestService(t)
	for _, c := range [][2]string{
		{"not an email", password},
		{"Coach <coach@example.com>", password},
		{email, "short"},
		{email, strings.Repeat("x", maxPasswordBytes+1)},
	} {
		if err := s.SetPassword(t.Context(), c[0], c[1]); err == nil {
			t.Errorf("%q with %d bytes was accepted", c[0], len(c[1]))
		}
	}
}

func TestPasswordHash(t *testing.T) {
	first, second := hashPassword(password), hashPassword(password)
	if first == second || strings.Contains(first, password) {
		t.Error("hashes must be salted")
	}
	if ok, err := verifyPassword(password, first); !ok || err != nil {
		t.Errorf("ok = %t, error = %v", ok, err)
	}
	if _, err := verifyPassword(password, "x"); err == nil {
		t.Error("a broken hash was accepted")
	}
}
