package database

import (
	"context"
	"fmt"
	"math/rand/v2"
	"os"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// newTestPool returns a pool whose connections use a fresh, empty schema.
func newTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		if os.Getenv("CI") != "" {
			t.Fatal("TEST_DATABASE_URL must be set in CI")
		}
		t.Skip("TEST_DATABASE_URL is not set")
	}
	ctx := context.Background()

	admin, err := Open(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(admin.Close)

	schema := fmt.Sprintf("test_%d", rand.Uint64())
	quoted := pgx.Identifier{schema}.Sanitize()
	if _, err := admin.Exec(ctx, "CREATE SCHEMA "+quoted); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := admin.Exec(context.Background(), "DROP SCHEMA "+quoted+" CASCADE"); err != nil {
			t.Error(err)
		}
	})

	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	cfg.ConnConfig.RuntimeParams["search_path"] = schema
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	return pool
}

func TestMigrateIsRepeatable(t *testing.T) {
	pool := newTestPool(t)
	for range 2 {
		if err := Migrate(t.Context(), pool); err != nil {
			t.Fatal(err)
		}
	}
}

func TestMigrationsCanBeRolledBack(t *testing.T) {
	pool := newTestPool(t)
	provider, closeDB, err := newProvider(pool)
	if err != nil {
		t.Fatal(err)
	}
	defer closeDB()
	if _, err := provider.Up(t.Context()); err != nil {
		t.Fatal(err)
	}
	if _, err := provider.DownTo(t.Context(), 0); err != nil {
		t.Fatal(err)
	}
	if _, err := provider.Up(t.Context()); err != nil {
		t.Fatalf("migrate again after rollback: %v", err)
	}
}

func TestSchemaConstraints(t *testing.T) {
	pool := newTestPool(t)
	if err := Migrate(t.Context(), pool); err != nil {
		t.Fatal(err)
	}
	var coachID int64
	err := pool.QueryRow(t.Context(),
		"INSERT INTO coaches (email, password_hash) VALUES ('coach@example.com', 'x') RETURNING id").Scan(&coachID)
	if err != nil {
		t.Fatal(err)
	}

	if _, err := pool.Exec(t.Context(),
		"INSERT INTO coaches (email, password_hash) VALUES ('Coach@Example.com', 'x')"); err == nil {
		t.Error("the same email in different case was accepted twice")
	}
	if _, err := pool.Exec(t.Context(),
		"INSERT INTO teams (coach_id, name, lineup_size) VALUES ($1, 'First team', 0)", coachID); err == nil {
		t.Error("a lineup size of 0 was accepted")
	}
	if _, err := pool.Exec(t.Context(),
		"INSERT INTO teams (coach_id, name, lineup_size) VALUES ($1, 'First team', 6)", coachID); err != nil {
		t.Errorf("a lineup size of 6 was rejected: %v", err)
	}
}

func TestOpenFailsWhenDatabaseIsUnreachable(t *testing.T) {
	if _, err := Open(t.Context(), "postgres://user@127.0.0.1:1/none?connect_timeout=1"); err == nil {
		t.Fatal("expected an error")
	}
}
