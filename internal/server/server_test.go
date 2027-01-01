package server

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
)

type stubDB struct{ err error }

func (s stubDB) Ping(context.Context) error { return s.err }

var frontend = fstest.MapFS{
	"index.html":         {Data: []byte("<title>SpinPlan</title>")},
	"favicon.svg":        {Data: []byte("<svg/>")},
	"assets/app-1234.js": {Data: []byte("console.log(1)")},
}

func request(t *testing.T, db Pinger, method, target string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	New(Dependencies{DB: db, Frontend: frontend}).ServeHTTP(rec, httptest.NewRequest(method, target, nil))
	return rec
}

func TestHealth(t *testing.T) {
	if rec := request(t, stubDB{}, "GET", "/api/health"); rec.Code != http.StatusOK {
		t.Errorf("healthy database: status = %d", rec.Code)
	}

	rec := request(t, stubDB{errors.New("password=secret")}, "GET", "/api/health")
	if rec.Code != http.StatusServiceUnavailable {
		t.Errorf("failing database: status = %d", rec.Code)
	}
	if strings.Contains(rec.Body.String(), "secret") {
		t.Error("the response exposes the database error")
	}
}

func TestRouting(t *testing.T) {
	tests := []struct {
		name, method, target string
		status               int
		body, cacheControl   string
	}{
		{"root", "GET", "/", 200, "SpinPlan", "no-cache"},
		{"index file", "GET", "/index.html", 200, "SpinPlan", "no-cache"},
		{"client-side route", "GET", "/staerke", 200, "SpinPlan", "no-cache"},
		{"hashed asset", "GET", "/assets/app-1234.js", 200, "console.log", "public, max-age=31536000, immutable"},
		{"other file", "GET", "/favicon.svg", 200, "<svg/>", ""},
		{"missing asset", "GET", "/assets/old.js", 404, "", ""},
		{"asset directory", "GET", "/assets/", 404, "", ""},
		{"unknown API route", "GET", "/api/unknown", 404, "not_found", "no-store"},
		{"write to frontend", "POST", "/", 405, "", ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			rec := request(t, stubDB{}, tt.method, tt.target)
			if rec.Code != tt.status {
				t.Errorf("status = %d, want %d", rec.Code, tt.status)
			}
			if !strings.Contains(rec.Body.String(), tt.body) {
				t.Errorf("body = %q, want it to contain %q", rec.Body, tt.body)
			}
			if got := rec.Header().Get("Cache-Control"); got != tt.cacheControl {
				t.Errorf("Cache-Control = %q, want %q", got, tt.cacheControl)
			}
		})
	}
}

func TestSecurityHeaders(t *testing.T) {
	rec := request(t, stubDB{}, "GET", "/")
	for _, name := range []string{"Content-Security-Policy", "X-Content-Type-Options", "Referrer-Policy"} {
		if rec.Header().Get(name) == "" {
			t.Errorf("%s is missing", name)
		}
	}
}
