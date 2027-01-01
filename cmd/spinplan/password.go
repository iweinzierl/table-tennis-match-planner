package main

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"strings"

	"golang.org/x/term"

	"github.com/iweinzierl/table-tennis-match-planner/internal/account"
	"github.com/iweinzierl/table-tennis-match-planner/internal/config"
	"github.com/iweinzierl/table-tennis-match-planner/internal/database"
)

// setPassword creates a coach or changes their password. There is no open
// registration, so this is how accounts come into being.
func setPassword(ctx context.Context, email string) error {
	cfg, err := config.Load(os.Getenv)
	if err != nil {
		return fmt.Errorf("load configuration: %w", err)
	}
	password, err := readPassword()
	if err != nil {
		return fmt.Errorf("read password: %w", err)
	}
	pool, err := database.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()
	if err := account.NewService(pool).SetPassword(ctx, email, password); err != nil {
		return err
	}
	fmt.Println("Password saved.")
	return nil
}

// readPassword asks for the password without showing it. When the input is
// not a terminal, it reads the first line.
func readPassword() (string, error) {
	fd := int(os.Stdin.Fd())
	if !term.IsTerminal(fd) {
		line, err := bufio.NewReader(os.Stdin).ReadString('\n')
		if err != nil && !errors.Is(err, io.EOF) {
			return "", err
		}
		return strings.TrimRight(line, "\r\n"), nil
	}
	var entries [2]string
	for i, prompt := range []string{"New password: ", "Repeat password: "} {
		fmt.Print(prompt)
		entry, err := term.ReadPassword(fd)
		fmt.Println()
		if err != nil {
			return "", err
		}
		entries[i] = string(entry)
	}
	if entries[0] != entries[1] {
		return "", errors.New("the passwords do not match")
	}
	return entries[0], nil
}
