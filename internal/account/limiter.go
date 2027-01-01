package account

import (
	"sync"
	"time"
)

const (
	maxAttempts   = 10
	attemptWindow = 15 * time.Minute
)

// attemptLimiter bounds password guesses per email address. All counters
// restart together at the end of a window, which also bounds their number.
// They live in memory, because the app runs as a single instance.
type attemptLimiter struct {
	mu        sync.Mutex
	windowEnd time.Time
	attempts  map[string]int
}

func (l *attemptLimiter) allow(key string, now time.Time) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if !now.Before(l.windowEnd) {
		l.windowEnd = now.Add(attemptWindow)
		l.attempts = make(map[string]int)
	}
	if l.attempts[key] >= maxAttempts {
		return false
	}
	l.attempts[key]++
	return true
}

func (l *attemptLimiter) reset(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.attempts, key)
}
