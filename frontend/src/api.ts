export type Team = { name: string; league: string; lineupSize: number };

/** `id` is 0 for a player who is not stored yet. */
export type Player = { id: number; name: string; ttr: number };

/** Dates are written as YYYY-MM-DD; both are part of the period. */
export type BlockedPeriod = { name: string; startsOn: string; endsOn: string };

export type HalfSeason = BlockedPeriod & {
  /** ISO numbers, 1 for Monday to 7 for Sunday. */
  weekdays: number[];
  blockedPeriods: BlockedPeriod[];
};

export type Setup = {
  team: Team | null;
  players: Player[];
  halfSeason: HalfSeason | null;
  matchDays: string[];
};

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`The server answered with status ${status}`);
    this.status = status;
  }
}

async function request(
  method: string,
  path: string,
  body?: unknown,
): Promise<Response> {
  const response = await fetch(path, {
    method,
    headers:
      body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new ApiError(response.status);
  return response;
}

async function json<T>(response: Promise<Response>): Promise<T> {
  return (await response).json();
}

export const api = {
  session: () => json<{ email: string | null }>(request("GET", "/api/session")),
  login: (email: string, password: string) =>
    request("POST", "/api/session", { email, password }),
  logout: () => request("DELETE", "/api/session"),
  setup: () => json<Setup>(request("GET", "/api/setup")),
  saveTeam: (team: Team) =>
    json<Setup>(request("PUT", "/api/setup/team", team)),
  savePlayers: (players: Player[]) =>
    json<Setup>(request("PUT", "/api/setup/players", players)),
  saveHalfSeason: (halfSeason: HalfSeason) =>
    json<Setup>(request("PUT", "/api/setup/half-season", halfSeason)),
};
