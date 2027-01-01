// Package account manages the coaches' logins.
package account

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"errors"
	"fmt"
	"net/mail"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/iweinzierl/table-tennis-match-planner/internal/store"
)

const (
	// SessionDuration is how long a login stays valid.
	SessionDuration = 30 * 24 * time.Hour

	minPasswordLength = 12
	maxPasswordBytes  = 1024
)

var (
	// ErrInvalidCredentials does not reveal whether the email exists.
	ErrInvalidCredentials = errors.New("email or password is wrong")
	// ErrTooManyAttempts asks the caller to try again later.
	ErrTooManyAttempts = errors.New("too many login attempts")
	// ErrNoSession means that a session is unknown or expired.
	ErrNoSession = errors.New("no valid session")
)

// Coach is a logged-in user.
type Coach struct {
	ID    int64
	Email string
}

// Service creates accounts and sessions.
type Service struct {
	pool      *pgxpool.Pool
	queries   *store.Queries
	limiter   attemptLimiter
	dummyHash string
}

// NewService returns a service that stores its data in pool.
func NewService(pool *pgxpool.Pool) *Service {
	return &Service{pool: pool, queries: store.New(pool), dummyHash: hashPassword(rand.Text())}
}

// SetPassword creates the coach or replaces the password of an existing one.
// It ends all sessions of that coach.
func (s *Service) SetPassword(ctx context.Context, email, password string) error {
	email = strings.TrimSpace(email)
	if address, err := mail.ParseAddress(email); err != nil || address.Address != email {
		return fmt.Errorf("%q is not an email address", email)
	}
	if utf8.RuneCountInString(password) < minPasswordLength {
		return fmt.Errorf("the password needs at least %d characters", minPasswordLength)
	}
	if len(password) > maxPasswordBytes {
		return errors.New("the password is too long")
	}
	hash := hashPassword(password)
	return pgx.BeginFunc(ctx, s.pool, func(tx pgx.Tx) error {
		queries := s.queries.WithTx(tx)
		id, err := queries.UpsertCoach(ctx, store.UpsertCoachParams{Email: email, PasswordHash: hash})
		if err != nil {
			return fmt.Errorf("save coach: %w", err)
		}
		if err := queries.DeleteSessionsOfCoach(ctx, id); err != nil {
			return fmt.Errorf("end sessions: %w", err)
		}
		return nil
	})
}

// Login checks the credentials and returns the token of a new session.
func (s *Service) Login(ctx context.Context, email, password string) (string, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	if len(password) > maxPasswordBytes {
		return "", ErrInvalidCredentials
	}
	if !s.limiter.allow(email, time.Now()) {
		return "", ErrTooManyAttempts
	}

	coach, err := s.queries.GetCoachByEmail(ctx, email)
	unknown := errors.Is(err, pgx.ErrNoRows)
	if err != nil && !unknown {
		return "", fmt.Errorf("find coach: %w", err)
	}
	if unknown {
		// Do the same work as for a known email, so that the response time
		// does not reveal which emails exist.
		coach.PasswordHash = s.dummyHash
	}
	matches, err := verifyPassword(password, coach.PasswordHash)
	if err != nil {
		return "", err
	}
	if unknown || !matches {
		return "", ErrInvalidCredentials
	}
	s.limiter.reset(email)

	if err := s.queries.DeleteExpiredCoachSessions(ctx); err != nil {
		return "", fmt.Errorf("delete expired sessions: %w", err)
	}
	token := rand.Text()
	err = s.queries.CreateCoachSession(ctx, store.CreateCoachSessionParams{
		TokenHash: hashToken(token),
		CoachID:   coach.ID,
		ExpiresAt: time.Now().Add(SessionDuration),
	})
	if err != nil {
		return "", fmt.Errorf("create session: %w", err)
	}
	return token, nil
}

// Authenticate returns the coach who owns the session, or ErrNoSession.
func (s *Service) Authenticate(ctx context.Context, token string) (Coach, error) {
	row, err := s.queries.GetCoachBySession(ctx, hashToken(token))
	if errors.Is(err, pgx.ErrNoRows) {
		return Coach{}, ErrNoSession
	}
	if err != nil {
		return Coach{}, fmt.Errorf("find session: %w", err)
	}
	return Coach{ID: row.ID, Email: row.Email}, nil
}

// Logout ends the session.
func (s *Service) Logout(ctx context.Context, token string) error {
	if err := s.queries.DeleteCoachSession(ctx, hashToken(token)); err != nil {
		return fmt.Errorf("delete session: %w", err)
	}
	return nil
}

// hashToken keeps usable tokens out of the database. Tokens are random, so
// they need no slow hash.
func hashToken(token string) []byte {
	hash := sha256.Sum256([]byte(token))
	return hash[:]
}
