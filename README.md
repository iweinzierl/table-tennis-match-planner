# SpinPlan

SpinPlan helps amateur-league table tennis coaches prepare the meeting where a
half-season's match dates are agreed. Players mark the days they cannot play;
the coach sees which match days are possible and how strong the team would be.

## Technology

A single Go binary serves the JSON API and the embedded React frontend, and
stores its data in PostgreSQL. Pending database migrations run at startup.

| Path | Content |
| --- | --- |
| `cmd/spinplan` | Entry point |
| `internal/server` | HTTP routes |
| `internal/account` | Coach accounts, login and sessions |
| `internal/planning` | Team, players, half-season and match days |
| `internal/availability` | Personal player links and the dates players cannot play |
| `internal/strength` | Ranks match days by team strength |
| `internal/meeting` | Matches, agreed dates and the shortlist of match days |
| `internal/store` | SQL queries and the code sqlc generates from them |
| `internal/database` | Connection and migrations |
| `internal/web` | Embeds the frontend build |
| `frontend` | React, TypeScript, Vite, Tailwind CSS |

Code, comments and documentation are in English. The user interface is in
German; its texts live in `frontend/src/i18n`.

## Development

You need Go 1.27, Node.js 22.12 or newer, and Docker for the database.

```sh
npm --prefix frontend ci
make db                       # PostgreSQL on localhost:5432
make run                      # API on http://localhost:8080
npm --prefix frontend run dev # Frontend on http://localhost:5173
```

Run `make lint`, `make test` and `make e2e` before opening a pull request.
The browser tests need `npx playwright install chromium` in `frontend` once.
Without `TEST_DATABASE_URL`, a plain `go test ./...` skips the database tests;
the Makefile sets it to the development database, where each test uses its own
temporary schema.

### Coach accounts

There is no open registration. Create an account, or change its password, with

```sh
go run ./cmd/spinplan set-password coach@example.com
```

It reads `DATABASE_URL` and needs the schema, so start the server once before.
The session cookie is only sent over HTTPS or to `localhost`; Safari refuses it
on `http://localhost`, so use another browser for development.

### Database changes

Add a migration in `internal/database/migrations` and queries in
`internal/store/queries.sql`, then run `make generate`.

### Personal links

Players have no account. The coach creates a link per player, which ends in
`/termine#<token>`. Browsers never send the part after `#` to a server, and the
frontend passes the token in the `Authorization` header, so it stays out of
logs. The database only holds a hash; a lost link must be replaced.

## Deployment

See [deploy/README.md](deploy/README.md).

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | required | PostgreSQL connection URL |
| `PORT` | `8080` | HTTP port |

`GET /api/health` returns 200 when the database answers and 503 otherwise.
