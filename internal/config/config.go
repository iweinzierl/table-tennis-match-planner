// Package config reads the application settings from the environment.
package config

import (
	"errors"
	"fmt"
	"strconv"
)

// Config holds everything the server needs to start.
type Config struct {
	DatabaseURL string
	Port        int
}

// Load reads the configuration through getenv, which is os.Getenv outside tests.
func Load(getenv func(string) string) (Config, error) {
	cfg := Config{DatabaseURL: getenv("DATABASE_URL"), Port: 8080}
	if cfg.DatabaseURL == "" {
		return Config{}, errors.New("DATABASE_URL is required")
	}
	if raw := getenv("PORT"); raw != "" {
		port, err := strconv.Atoi(raw)
		if err != nil || port < 1 || port > 65535 {
			return Config{}, fmt.Errorf("PORT must be a number between 1 and 65535, got %q", raw)
		}
		cfg.Port = port
	}
	return cfg, nil
}
