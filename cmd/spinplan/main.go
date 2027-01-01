// Command spinplan serves the SpinPlan web application.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/iweinzierl/table-tennis-match-planner/internal/account"
	"github.com/iweinzierl/table-tennis-match-planner/internal/availability"
	"github.com/iweinzierl/table-tennis-match-planner/internal/config"
	"github.com/iweinzierl/table-tennis-match-planner/internal/database"
	"github.com/iweinzierl/table-tennis-match-planner/internal/meeting"
	"github.com/iweinzierl/table-tennis-match-planner/internal/planning"
	"github.com/iweinzierl/table-tennis-match-planner/internal/server"
	"github.com/iweinzierl/table-tennis-match-planner/internal/web"
)

const shutdownTimeout = 10 * time.Second

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, nil)))

	command, ok := parseCommand(os.Args[1:])
	if !ok {
		fmt.Fprintln(os.Stderr, "usage: spinplan [healthcheck | set-password <email>]")
		os.Exit(2)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	err := command(ctx)
	stop()
	if err != nil {
		slog.Error("spinplan failed", "error", err)
		os.Exit(1)
	}
}

func parseCommand(args []string) (func(context.Context) error, bool) {
	switch {
	case len(args) == 0:
		return run, true
	case len(args) == 1 && args[0] == "healthcheck":
		return healthcheck, true
	case len(args) == 2 && args[0] == "set-password":
		return func(ctx context.Context) error { return setPassword(ctx, args[1]) }, true
	default:
		return nil, false
	}
}

func run(ctx context.Context) error {
	cfg, err := config.Load(os.Getenv)
	if err != nil {
		return fmt.Errorf("load configuration: %w", err)
	}
	pool, err := database.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		return err
	}

	srv := &http.Server{
		Addr: fmt.Sprintf(":%d", cfg.Port),
		Handler: server.New(server.Dependencies{
			DB:           pool,
			Accounts:     account.NewService(pool),
			Planning:     planning.NewService(pool),
			Availability: availability.NewService(pool),
			Meeting:      meeting.NewService(pool),
			Frontend:     web.Files(),
		}),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       2 * time.Minute,
	}
	failed := make(chan error, 1)
	go func() { failed <- srv.ListenAndServe() }()
	slog.Info("server started", "port", cfg.Port)

	select {
	case err := <-failed:
		return fmt.Errorf("serve: %w", err)
	case <-ctx.Done():
	}
	shutdownCtx, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		return fmt.Errorf("shut down: %w", err)
	}
	return nil
}

// healthcheck lets the container image, which has no shell or curl, probe the
// running server.
func healthcheck(ctx context.Context) error {
	cfg, err := config.Load(os.Getenv)
	if err != nil {
		return fmt.Errorf("load configuration: %w", err)
	}
	ctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, fmt.Sprintf("http://127.0.0.1:%d/api/health", cfg.Port), nil)
	if err != nil {
		return err
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return errors.New("server is unhealthy: " + resp.Status)
	}
	return nil
}
