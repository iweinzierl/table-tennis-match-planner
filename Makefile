DATABASE_URL ?= postgres://spinplan:spinplan@localhost:5432/spinplan
TEST_DATABASE_URL ?= $(DATABASE_URL)
export DATABASE_URL TEST_DATABASE_URL

.PHONY: db run build generate test lint e2e

db: ## Start the development database
	docker compose up -d --wait db

run: ## Run the API on :8080 (start the frontend with `npm run dev` in frontend/)
	go run ./cmd/spinplan

build: ## Build the frontend and the server binary that embeds it
	npm --prefix frontend run build
	CGO_ENABLED=0 go build -o bin/spinplan ./cmd/spinplan

generate: ## Regenerate the query code after changing migrations or queries.sql
	go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.32.0 generate

test: ## Run backend and frontend tests
	go test ./...
	npm --prefix frontend test

lint:
	test -z "$$(gofmt -l cmd internal)"
	go vet ./...
	npm --prefix frontend run lint

e2e: build ## Run browser tests against the built application
	npm --prefix frontend run e2e
