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

export type Schedule = {
  teamName: string;
  halfSeason: HalfSeason | null;
  matchDays: string[];
};

export type PlayerResponse = {
  respondedAt: string;
  enteredBy: "player" | "coach";
  note: string;
  /** Match days were added after the response. */
  outdated: boolean;
  unavailable: string[];
};

/** What a player's personal link shows. */
export type Sheet = Schedule & {
  playerName: string;
  response: PlayerResponse | null;
};

export type PlayerStatus = {
  id: number;
  name: string;
  ttr: number;
  hasLink: boolean;
  response: PlayerResponse | null;
};

/** Players are listed by their position in the team. */
export type Overview = Schedule & {
  lineupSize: number;
  players: PlayerStatus[];
};

/** A match day with the expected lineup. Players are given by ID. */
export type RankedDay = {
  date: string;
  /** Average TTR of the lineup, or null when too few players are available. */
  strength: number | null;
  lineup: number[];
  unavailable: number[];
  /** These count as available, but have not answered for this day yet. */
  unconfirmed: number[];
};

export type MatchDetails = {
  opponent: string;
  isHome: boolean;
  /** Local start time as HH:MM. */
  time: string;
  note: string;
};

/** `date` is null until the coaches have agreed on a day. */
export type Match = MatchDetails & { id: number; date: string | null };

export type Plan = {
  matches: Match[];
  /** Days that the coach wants to offer at the meeting. */
  shortlist: string[];
};

/** `ranking` holds the match days, strongest first. */
export type Strength = Overview & Plan & { ranking: RankedDay[] };

export type Answer = { note: string; unavailable: string[] };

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
  token?: string,
): Promise<Response> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token !== undefined) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(path, {
    method,
    headers,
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

  strength: () => json<Strength>(request("GET", "/api/strength")),
  addMatch: (match: MatchDetails) =>
    json<Plan>(request("POST", "/api/matches", match)),
  updateMatch: (id: number, match: MatchDetails) =>
    json<Plan>(request("PUT", `/api/matches/${id}`, match)),
  deleteMatch: (id: number) =>
    json<Plan>(request("DELETE", `/api/matches/${id}`)),
  setMatchDate: (id: number, date: string | null) =>
    json<Plan>(request("PUT", `/api/matches/${id}/date`, date)),
  setShortlisted: (day: string, shortlisted: boolean) =>
    json<Plan>(
      request(shortlisted ? "PUT" : "DELETE", `/api/shortlist/${day}`),
    ),
  overview: () => json<Overview>(request("GET", "/api/availability")),
  answerAsCoach: (playerId: number, answer: Answer) =>
    json<Overview>(request("PUT", `/api/availability/${playerId}`, answer)),
  createLink: (playerId: number) =>
    json<{ token: string }>(
      request("POST", `/api/availability/${playerId}/link`),
    ),

  sheet: (token: string) =>
    json<Sheet>(request("GET", "/api/sheet", undefined, token)),
  answerAsPlayer: (token: string, answer: Answer) =>
    json<Sheet>(request("PUT", "/api/sheet", answer, token)),
};
