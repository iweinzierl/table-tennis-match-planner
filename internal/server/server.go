// Package server exposes the API and the frontend over HTTP.
package server

import (
	"context"
	"encoding/json"
	"io/fs"
	"log/slog"
	"net/http"
	"path"
	"strings"
	"time"

	"github.com/iweinzierl/table-tennis-match-planner/internal/account"
	"github.com/iweinzierl/table-tennis-match-planner/internal/availability"
	"github.com/iweinzierl/table-tennis-match-planner/internal/meeting"
	"github.com/iweinzierl/table-tennis-match-planner/internal/planning"
)

const healthTimeout = 2 * time.Second

// Pinger reports whether the database answers.
type Pinger interface {
	Ping(ctx context.Context) error
}

// Dependencies are the parts of the application that the server exposes.
type Dependencies struct {
	DB           Pinger
	Accounts     *account.Service
	Planning     *planning.Service
	Availability *availability.Service
	Meeting      *meeting.Service
	Frontend     fs.FS
}

// New returns the handler for all requests.
func New(deps Dependencies) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", handleHealth(deps.DB))
	(&api{
		accounts: deps.Accounts, planning: deps.Planning,
		availability: deps.Availability, meeting: deps.Meeting,
	}).register(mux)
	mux.HandleFunc("/api/", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "not_found"})
	})
	mux.HandleFunc("/", handleFrontend(deps.Frontend))
	// Other websites must not be able to send requests with the coach's cookie.
	return withSecurityHeaders(http.NewCrossOriginProtection().Handler(mux))
}

func handleHealth(db Pinger) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), healthTimeout)
		defer cancel()
		if err := db.Ping(ctx); err != nil {
			slog.ErrorContext(ctx, "database health check failed", "error", err)
			writeJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "unavailable"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	}
}

// handleFrontend serves built files and falls back to index.html, so that the
// browser can open any client-side route directly.
func handleFrontend(files fs.FS) http.HandlerFunc {
	fileServer := http.FileServerFS(files)
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		name := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
		info, err := fs.Stat(files, name)
		isFile := err == nil && !info.IsDir() && name != "index.html"

		switch {
		case isFile && strings.HasPrefix(name, "assets/"):
			// Vite puts a content hash in these names.
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
			fileServer.ServeHTTP(w, r)
		case isFile:
			fileServer.ServeHTTP(w, r)
		case strings.HasPrefix(r.URL.Path, "/assets/"):
			http.NotFound(w, r)
		default:
			w.Header().Set("Cache-Control", "no-cache")
			http.ServeFileFS(w, withRootPath(r), files, "index.html")
		}
	}
}

// withRootPath keeps http.ServeFileFS from redirecting requests for
// /index.html, which it would do based on the original path.
func withRootPath(r *http.Request) *http.Request {
	clone := r.Clone(r.Context())
	clone.URL.Path = "/"
	return clone
}

func withSecurityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Security-Policy",
			"default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'")
		h.Set("X-Content-Type-Options", "nosniff")
		// Player links carry a secret in the URL; never pass it on.
		h.Set("Referrer-Policy", "no-referrer")
		next.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(body); err != nil {
		slog.Error("write response", "error", err)
	}
}
