package config

import "testing"

func TestLoad(t *testing.T) {
	tests := []struct {
		name    string
		env     map[string]string
		want    Config
		wantErr bool
	}{
		{"defaults", map[string]string{"DATABASE_URL": "postgres://db"}, Config{"postgres://db", 8080}, false},
		{"custom port", map[string]string{"DATABASE_URL": "postgres://db", "PORT": "9000"}, Config{"postgres://db", 9000}, false},
		{"missing database", map[string]string{}, Config{}, true},
		{"port is not a number", map[string]string{"DATABASE_URL": "postgres://db", "PORT": "http"}, Config{}, true},
		{"port out of range", map[string]string{"DATABASE_URL": "postgres://db", "PORT": "70000"}, Config{}, true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := Load(func(key string) string { return tt.env[key] })
			if (err != nil) != tt.wantErr {
				t.Fatalf("error = %v, wantErr %v", err, tt.wantErr)
			}
			if got != tt.want {
				t.Errorf("got %+v, want %+v", got, tt.want)
			}
		})
	}
}
