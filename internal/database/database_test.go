package database

import (
	"testing"

	"github.com/iweinzierl/table-tennis-match-planner/internal/database/dbtest"
)

func TestMigrateIsRepeatable(t *testing.T) {
	pool := dbtest.NewPool(t)
	for range 2 {
		if err := Migrate(t.Context(), pool); err != nil {
			t.Fatal(err)
		}
	}
}

func TestMigrationsCanBeRolledBack(t *testing.T) {
	pool := dbtest.NewPool(t)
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
	pool := dbtest.NewPool(t)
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
