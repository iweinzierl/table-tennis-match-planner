import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { App } from "./App";
import type {
  Answer,
  HalfSeason,
  Match,
  MatchDetails,
  Overview,
  Plan,
  Player,
  PlayerStatus,
  RankedDay,
  Setup,
  Sheet,
} from "./api";
import { messages } from "./i18n";

const emptySetup: Setup = {
  team: null,
  players: [],
  halfSeason: null,
  matchDays: [],
};
const team = { name: "TTC", league: "", lineupSize: 4 };
const ada = { id: 1, name: "Ada", ttr: 1700 };
const ben = { id: 2, name: "Ben", ttr: 1600 };

const schedule = {
  teamName: "TTC",
  halfSeason: {
    name: "Rückrunde",
    startsOn: "2027-01-04",
    endsOn: "2027-01-17",
    weekdays: [1, 5],
    blockedPeriods: [],
  },
  // Monday and Friday of two weeks
  matchDays: ["2027-01-04", "2027-01-08", "2027-01-11", "2027-01-15"],
};
const answered = (answer: Answer): PlayerStatus["response"] => ({
  ...answer,
  respondedAt: "2027-01-01T12:00:00Z",
  enteredBy: "player",
  outdated: false,
});

const rankedDay = (
  date: string,
  strength: number | null,
  lineup: number[],
  unavailable: number[],
): RankedDay => ({ date, strength, lineup, unavailable, unconfirmed: [3] });

// A small stand-in for the server.
let email: string | null;
let setup: Setup;
let overview: Overview;
let sheet: Sheet;
let ranking: RankedDay[];
let plan: Plan;
let failWith: number | undefined;
let requests: {
  method: string;
  path: string;
  body: unknown;
  token: string | undefined;
}[];

function changePlan(method: string, path: string, body: unknown): Plan {
  const [, , resource, key, part] = path.split("/");
  const { matches, shortlist } = plan;
  if (resource === "shortlist") {
    const others = shortlist.filter((day) => day !== key);
    return {
      matches,
      shortlist: method === "PUT" ? [...others, key as string] : others,
    };
  }
  if (method === "POST") {
    const added = { ...(body as MatchDetails), id: 50, date: null };
    return { matches: [...matches, added], shortlist };
  }
  const id = Number(key);
  if (method === "DELETE")
    return { matches: matches.filter((match) => match.id !== id), shortlist };
  const update =
    part === "date" ? { date: body as string | null } : (body as MatchDetails);
  return {
    matches: matches.map((match) =>
      match.id === id ? { ...match, ...update } : match,
    ),
    shortlist,
  };
}

function respond(method: string, path: string, body: unknown): Response {
  if (failWith) return new Response(null, { status: failWith });
  if (/^\/api\/(matches|shortlist)/.test(path)) {
    plan = changePlan(method, path, body);
    return Response.json(plan);
  }
  switch (`${method} ${path}`) {
    case "GET /api/session":
      return Response.json({ email });
    case "POST /api/session":
      email = "coach@example.com";
      return new Response(null, { status: 204 });
    case "DELETE /api/session":
      email = null;
      return new Response(null, { status: 204 });
    case "GET /api/strength":
      return Response.json({ ...overview, ...plan, ranking });
    case "GET /api/availability":
      return Response.json(overview);
    case "PUT /api/availability/1":
      overview = {
        ...overview,
        players: overview.players.map((player) =>
          player.id === 1
            ? { ...player, response: answered(body as Answer) }
            : player,
        ),
      };
      return Response.json(overview);
    case "POST /api/availability/1/link":
      return Response.json({ token: "NEW" });
    case "GET /api/sheet":
      return Response.json(sheet);
    case "PUT /api/sheet":
      sheet = { ...sheet, response: answered(body as Answer) };
      return Response.json(sheet);
    case "PUT /api/setup/team":
      setup = { ...setup, team: body as Setup["team"] };
      break;
    case "PUT /api/setup/players":
      setup = {
        ...setup,
        players: (body as Player[]).map((player, index) => ({
          ...player,
          id: player.id || 100 + index,
        })),
      };
      break;
    case "PUT /api/setup/half-season":
      setup = {
        ...setup,
        halfSeason: body as HalfSeason,
        matchDays: ["2027-01-04"],
      };
  }
  return Response.json(setup);
}

beforeEach(() => {
  email = "coach@example.com";
  setup = { ...emptySetup, team, players: [ada, ben] };
  overview = {
    ...schedule,
    lineupSize: 2,
    players: [
      { id: 1, name: "Ada", ttr: 1700, hasLink: false, response: null },
      {
        id: 2,
        name: "Ben",
        ttr: 1600,
        hasLink: true,
        response: answered({ note: "ab 20 Uhr", unavailable: ["2027-01-08"] }),
      },
    ],
  };
  ranking = [
    rankedDay("2027-01-11", 1650, [1, 2], []),
    rankedDay("2027-01-04", 1650, [1, 2], []),
    rankedDay("2027-01-15", 1500, [2, 3], [1]),
    rankedDay("2027-01-08", null, [3], [1, 2]),
  ];
  sheet = { ...schedule, playerName: "Ada", response: null };
  plan = { matches: [], shortlist: [] };
  failWith = undefined;
  requests = [];
  window.history.replaceState(null, "", "/mannschaft");
  vi.stubGlobal("fetch", async (path: string, init: RequestInit) => {
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    const token = new Headers(init.headers).get("Authorization") ?? undefined;
    requests.push({ method, path, body, token });
    return respond(method, path, body);
  });
});

const lastBody = () => requests.at(-1)?.body;
const section = (name: string) => screen.findByRole("form", { name });
const type = (element: HTMLElement, value: string) =>
  fireEvent.change(element, { target: { value } });
const click = (element: HTMLElement) => fireEvent.click(element);
const save = (form: HTMLElement) =>
  click(within(form).getByRole("button", { name: messages.form.save }));

test("offers to retry when the server does not answer", async () => {
  failWith = 503;
  render(<App />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    messages.loadFailed,
  );
  failWith = undefined;
  click(screen.getByRole("button", { name: messages.retry }));
  expect(await section(messages.team.title)).toBeVisible();
});

test.each([
  [401, messages.login.wrongCredentials],
  [429, messages.login.tooManyAttempts],
  [500, messages.login.failed],
])("explains a failed login with status %i", async (status, message) => {
  email = null;
  render(<App />);
  type(await screen.findByLabelText(messages.login.email), "a@example.com");
  type(screen.getByLabelText(messages.login.password), "secret");
  failWith = status;
  click(screen.getByRole("button", { name: messages.login.submit }));
  expect(await screen.findByRole("alert")).toHaveTextContent(message);
});

test("logs in and out", async () => {
  email = null;
  render(<App />);
  type(await screen.findByLabelText(messages.login.email), "a@example.com");
  type(screen.getByLabelText(messages.login.password), "secret");
  click(screen.getByRole("button", { name: messages.login.submit }));
  click(await screen.findByRole("button", { name: messages.logout }));
  expect(await screen.findByLabelText(messages.login.email)).toBeVisible();
  expect(requests.at(-1)?.method).toBe("DELETE");
});

test("asks for the team before players and half-season", async () => {
  setup = emptySetup;
  render(<App />);
  const form = await section(messages.team.title);
  expect(screen.getByText(messages.setup.teamFirst)).toBeVisible();

  type(within(form).getByLabelText(messages.team.name), "TTC");
  save(form);
  expect(await section(messages.players.title)).toBeVisible();
  expect(lastBody()).toEqual(team);
  expect(within(form).getByRole("status")).toHaveTextContent(
    messages.form.saved,
  );
});

test("reorders, removes and adds players", async () => {
  render(<App />);
  const form = await section(messages.players.title);
  const button = (name: string) => within(form).getByRole("button", { name });

  click(button(messages.players.moveUp("Ben")));
  click(button(messages.players.remove("Ada")));
  click(button(messages.players.add));
  type(
    within(form).getAllByLabelText(messages.players.name)[1] as HTMLElement,
    "Cem",
  );
  type(
    within(form).getAllByLabelText(messages.players.ttr)[1] as HTMLElement,
    "1500",
  );
  save(form);
  await within(form).findByText(messages.form.saved);
  expect(lastBody()).toEqual([ben, { id: 0, name: "Cem", ttr: 1500 }]);

  // The second save must refer to the stored player, not create another one.
  click(button(messages.players.moveUp("Cem")));
  expect(within(form).queryByText(messages.form.saved)).toBeNull();
  save(form);
  await within(form).findByText(messages.form.saved);
  expect(lastBody()).toEqual([{ id: 101, name: "Cem", ttr: 1500 }, ben]);
});

test("checks and saves the half-season", async () => {
  const text = messages.halfSeason;
  render(<App />);
  const form = await section(text.title);
  type(within(form).getByLabelText(text.name), "Rückrunde");
  type(within(form).getByLabelText(text.startsOn), "2027-04-30");
  type(within(form).getByLabelText(text.endsOn), "2027-01-04");
  save(form);
  expect(within(form).getByRole("alert")).toHaveTextContent(
    text.weekdayRequired,
  );

  click(within(form).getByLabelText("Montag"));
  save(form);
  expect(within(form).getByRole("alert")).toHaveTextContent(
    text.endBeforeStart,
  );

  type(within(form).getByLabelText(text.startsOn), "2027-01-04");
  type(within(form).getByLabelText(text.endsOn), "2027-04-30");
  save(form);
  expect(await within(form).findByText(text.matchDays(1))).toBeVisible();
  expect(lastBody()).toEqual({
    name: "Rückrunde",
    startsOn: "2027-01-04",
    endsOn: "2027-04-30",
    weekdays: [1],
    blockedPeriods: [],
  });
});

test("keeps the input when saving fails", async () => {
  render(<App />);
  const form = await section(messages.team.title);
  const name = within(form).getByLabelText(messages.team.name);
  type(name, "New name");
  failWith = 500;
  save(form);
  expect(await within(form).findByRole("alert")).toHaveTextContent(
    messages.form.failed,
  );
  expect(name).toHaveValue("New name");
});

test("returns to the login when the session has ended", async () => {
  render(<App />);
  const form = await section(messages.team.title);
  failWith = 401;
  save(form);
  await waitFor(() =>
    expect(screen.getByLabelText(messages.login.email)).toBeVisible(),
  );
});

const day = (name: string) =>
  within(screen.getByRole("region", { name: messages.editor.list })).getByRole(
    "button",
    { name },
  );
const savePlayerDates = () =>
  click(screen.getByRole("button", { name: messages.editor.save }));

test("a player marks days through the personal link", async () => {
  window.history.replaceState(null, "", "/termine#SECRET");
  render(<App />);
  expect(
    await screen.findByRole("heading", {
      name: messages.sheet.greeting("Ada"),
    }),
  ).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent(messages.editor.unsaved);

  click(screen.getByRole("button", { name: "Alle Freitage" }));
  click(day("Freitag, 15. Januar: Nicht möglich"));
  click(day("Montag, 4. Januar: Möglich"));
  expect(screen.getByText(messages.editor.count(2, 4))).toBeVisible();
  type(screen.getByLabelText(messages.editor.note), "ab 20 Uhr");
  savePlayerDates();

  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent(messages.form.saved),
  );
  expect(requests.at(-1)).toMatchObject({
    path: "/api/sheet",
    token: "Bearer SECRET",
    body: { note: "ab 20 Uhr", unavailable: ["2027-01-04", "2027-01-08"] },
  });
  // The token must not reach the server in any URL.
  expect(requests.some(({ path }) => path.includes("SECRET"))).toBe(false);

  click(day("Montag, 4. Januar: Nicht möglich"));
  expect(screen.getByRole("status")).toHaveTextContent(messages.editor.unsaved);
});

test("dragging with the mouse marks several days", async () => {
  window.history.replaceState(null, "", "/termine#SECRET");
  render(<App />);
  await screen.findByRole("region", { name: messages.editor.list });
  const mouse = { pointerType: "mouse", buttons: 1 };
  fireEvent.pointerDown(day("Montag, 4. Januar: Möglich"), mouse);
  fireEvent.pointerEnter(day("Freitag, 8. Januar: Möglich"), mouse);
  fireEvent.pointerEnter(day("Montag, 11. Januar: Möglich"), mouse);
  fireEvent.pointerEnter(day("Freitag, 15. Januar: Möglich"), {
    pointerType: "mouse",
    buttons: 0,
  });
  expect(screen.getByText(messages.editor.count(1, 4))).toBeVisible();
});

test("keeps the marked days when saving fails", async () => {
  window.history.replaceState(null, "", "/termine#SECRET");
  render(<App />);
  await screen.findByRole("region", { name: messages.editor.list });
  click(day("Montag, 4. Januar: Möglich"));
  failWith = 500;
  savePlayerDates();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    messages.form.failed,
  );
  expect(day("Montag, 4. Januar: Nicht möglich")).toBeVisible();
});

test("explains that a link is not valid", async () => {
  window.history.replaceState(null, "", "/termine#OLD");
  failWith = 404;
  render(<App />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    messages.sheet.unknownLink,
  );
});

test("asks to check the dates again after new match days", async () => {
  window.history.replaceState(null, "", "/termine#SECRET");
  const response = answered({ note: "", unavailable: [] });
  sheet = { ...sheet, response: response && { ...response, outdated: true } };
  render(<App />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    messages.editor.outdated,
  );
  savePlayerDates();
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(screen.getByRole("status")).toHaveTextContent(messages.form.saved);
});

test("the coach sees the responses and creates links", async () => {
  window.history.replaceState(null, "", "/");
  render(<App />);
  expect(
    await screen.findByText(messages.responses.answered(1, 2)),
  ).toBeVisible();
  const card = (name: string) => within(screen.getByRole("listitem", { name }));
  expect(card("Ben").getByText(/Fehlt an 1 von 4 Spieltagen/)).toBeVisible();
  expect(
    card("Ada").getByText(messages.responses.status.missing),
  ).toBeVisible();

  click(
    card("Ada").getByRole("button", { name: messages.responses.createLink }),
  );
  expect(
    await card("Ada").findByLabelText(messages.responses.linkLabel("Ada")),
  ).toHaveValue(`${window.location.origin}/termine#NEW`);

  // Ben's link would stop working, so this needs a confirmation.
  const before = requests.length;
  click(
    card("Ben").getByRole("button", { name: messages.responses.renewLink }),
  );
  expect(card("Ben").getByText(messages.responses.renewWarning)).toBeVisible();
  expect(requests).toHaveLength(before);
});

test("the coach enters dates for a player", async () => {
  window.history.replaceState(null, "", "/");
  render(<App />);
  const [edit] = await screen.findAllByRole("link", {
    name: messages.responses.edit,
  });
  click(edit as HTMLElement);
  expect(
    await screen.findByRole("heading", {
      name: messages.responses.editTitle("Ada"),
    }),
  ).toBeVisible();
  click(day("Montag, 11. Januar: Möglich"));
  savePlayerDates();
  await waitFor(() =>
    expect(lastBody()).toEqual({ note: "", unavailable: ["2027-01-11"] }),
  );
  click(screen.getByRole("link", { name: messages.responses.back }));
  expect(
    await screen.findByText(messages.responses.answered(2, 2)),
  ).toBeVisible();
});

test("guides a new coach to the setup", async () => {
  window.history.replaceState(null, "", "/");
  overview = {
    teamName: "",
    lineupSize: 0,
    halfSeason: null,
    matchDays: [],
    players: [],
  };
  render(<App />);
  click(
    await screen.findByRole("link", { name: messages.incomplete.goToSetup }),
  );
  expect(await section(messages.team.title)).toBeVisible();
});

async function openStrength() {
  overview.players.push({
    id: 3,
    name: "Cem",
    ttr: 1400,
    hasLink: false,
    response: null,
  });
  window.history.replaceState(null, "", "/spieltage");
  render(<App />);
  return within(
    await screen.findByRole("region", { name: messages.strength.list(4) }),
  );
}

const shownDays = () =>
  screen
    .getAllByRole("button")
    .filter((button) => button.hasAttribute("aria-expanded"))
    .map((row) => /\d+\. Januar/.exec(row.textContent ?? "")?.[0]);

test("ranks match days and shows the lineup of the best one", async () => {
  const list = await openStrength();
  expect(shownDays()).toEqual([
    "11. Januar",
    "4. Januar",
    "15. Januar",
    "8. Januar",
  ]);
  const lineup = list.getByRole("list", { name: messages.strength.lineup });
  const rows = within(lineup).getAllByRole("listitem");
  expect(rows.map((row) => row.textContent)).toEqual([
    "1. AdaSpielt1.700",
    "2. BenSpielt1.600",
    "3. CemErsatz · Unbestätigt1.400",
  ]);

  click(list.getByRole("button", { name: /8\. Januar.*KW/ }));
  const other = list.getByRole("list", { name: messages.strength.lineup });
  expect(
    within(other)
      .getAllByRole("listitem")
      .map((row) => row.textContent),
  ).toEqual([
    "1. AdaFehlt1.700",
    "2. BenFehlt1.600",
    "3. CemVerfügbar · Unbestätigt1.400",
  ]);
  click(list.getByRole("button", { name: /8\. Januar.*KW/ }));
  expect(
    list.queryByRole("list", { name: messages.strength.lineup }),
  ).toBeNull();
});

test("filters and sorts match days", async () => {
  await openStrength();
  const choose = (label: string, value: string) =>
    type(screen.getByLabelText(label), value);

  choose(messages.strength.sort, "date");
  expect(shownDays()).toEqual([
    "4. Januar",
    "8. Januar",
    "11. Januar",
    "15. Januar",
  ]);
  choose(messages.strength.filter, "full");
  expect(shownDays()).toEqual(["4. Januar", "11. Januar"]);
  choose(messages.strength.filter, "unplayable");
  expect(shownDays()).toEqual(["8. Januar"]);

  choose(messages.strength.filter, "all");
  click(screen.getByLabelText("Freitag"));
  expect(shownDays()).toEqual(["8. Januar", "15. Januar"]);
  click(screen.getByLabelText("Montag"));
  expect(shownDays()).toHaveLength(4);
  click(screen.getByLabelText("Freitag"));
  expect(shownDays()).toEqual(["4. Januar", "11. Januar"]);

  const summary = screen.getByRole("region", {
    name: messages.strength.summary,
  });
  expect(summary).toHaveTextContent("Alle dabei2 TageStärke 1.650");
  expect(summary).toHaveTextContent("Mit Ausfällen1 TagMindestens 1.500");
  expect(summary).toHaveTextContent("Nicht spielbar1 Tag");
});

test("shortlists match days", async () => {
  const list = await openStrength();
  const shortlist = list.getByRole("button", {
    name: messages.strength.shortlist("Mo., 4. Januar"),
  });
  click(shortlist);
  await waitFor(() =>
    expect(shortlist).toHaveAttribute("aria-pressed", "true"),
  );
  expect(requests.at(-1)).toMatchObject({
    method: "PUT",
    path: "/api/shortlist/2027-01-04",
  });
  type(screen.getByLabelText(messages.strength.filter), "shortlisted");
  expect(shownDays()).toEqual(["4. Januar"]);

  click(shortlist);
  expect(await screen.findByText(messages.strength.noMatch)).toBeVisible();
});

const match = (id: number, opponent: string, date: string | null): Match => ({
  id,
  opponent,
  date,
  isHome: id % 2 === 1,
  time: "19:30",
  note: "",
});

/** Returns the list of matches, which contains the panel of the open one. */
async function openMeeting() {
  window.history.replaceState(null, "", "/treffen");
  render(<App />);
  return within(
    await screen.findByRole("region", { name: messages.meeting.matches }),
  );
}

const agreeButtons = (list: Awaited<ReturnType<typeof openMeeting>>) =>
  within(list.getByRole("list", { name: messages.meeting.candidates }))
    .getAllByRole("button")
    .map((button) => button.getAttribute("aria-label"));

test("agrees on dates one match after the other", async () => {
  plan = {
    matches: [
      match(1, "SV Adler", "2027-01-04"),
      match(2, "TTC Linden", null),
      match(3, "VfL Kirchheim", null),
    ],
    shortlist: ["2027-01-15"],
  };
  const list = await openMeeting();
  const open = (name: string) => list.getByRole("button", { name });

  // The first open match is selected. Shortlisted days come first; the day of
  // the other match and the one with too few players are not offered.
  const isOpen = (name: RegExp) =>
    expect(list.getByRole("button", { name })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  isOpen(/TTC Linden/);
  expect(agreeButtons(list)).toEqual([
    "Fr., 15. Januar vereinbaren",
    "Mo., 11. Januar vereinbaren",
  ]);
  click(list.getByLabelText("Montag"));
  expect(agreeButtons(list)).toEqual(["Mo., 11. Januar vereinbaren"]);
  click(list.getByLabelText("Montag"));
  type(list.getByLabelText(messages.meeting.mode.label), "all");
  expect(agreeButtons(list)).toHaveLength(3);

  click(open("Mo., 11. Januar vereinbaren"));
  await waitFor(() => isOpen(/VfL Kirchheim/));
  expect(requests.at(-1)).toMatchObject({
    path: "/api/matches/2/date",
    body: "2027-01-11",
  });
  const progress = screen.getByRole("region", {
    name: messages.meeting.progress,
  });
  expect(progress).toHaveTextContent("Vereinbart2 von 3");
  expect(progress).toHaveTextContent("1.6502 von 2 in voller Besetzung");
  expect(progress).toHaveTextContent("Als Nächstes: VfL Kirchheim");

  failWith = 409;
  click(open("Fr., 15. Januar vereinbaren"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    messages.plan.dateTaken,
  );
});

test("adds, edits and removes a match", async () => {
  const text = messages.meeting;
  const list = await openMeeting();
  const button = (name: string) => list.getByRole("button", { name });
  expect(list.getByText(text.noMatches)).toBeVisible();

  click(button(text.add));
  type(list.getByLabelText(text.opponent), "SV Adler");
  type(list.getByLabelText(text.venue), "away");
  click(button(text.add));
  expect(
    await list.findByRole("button", { name: /Auswärts.*SV Adler/ }),
  ).toBeVisible();
  const details = { opponent: "SV Adler", isHome: false, time: "19:30" };
  expect(lastBody()).toEqual({ ...details, note: "" });

  click(button(text.edit));
  type(list.getByLabelText(text.note), "Derby");
  click(button(messages.form.save));
  expect(
    await list.findByRole("button", { name: /SV Adler.*Derby/ }),
  ).toBeVisible();
  expect(lastBody()).toEqual({ ...details, note: "Derby" });

  click(button(text.remove));
  expect(list.getByText(text.removeWarning("SV Adler"))).toBeVisible();
  click(list.getAllByRole("button", { name: text.remove })[1] as HTMLElement);
  expect(await list.findByText(text.noMatches)).toBeVisible();
});

test("marks an agreed date that is no match day any more", async () => {
  plan.matches = [match(1, "SV Adler", "2027-01-05")];
  const list = await openMeeting();
  expect(list.getByText(messages.meeting.notPossible)).toBeVisible();
  click(list.getByRole("button", { name: messages.meeting.clearDate }));
  expect(await list.findByText(messages.meeting.needsDate)).toBeVisible();
  expect(lastBody()).toBeNull();
});

test("copies the agreed dates or shows them for copying", async () => {
  plan.matches = [
    match(1, "SV Adler", "2027-01-11"),
    match(2, "TTC Linden", "2027-01-04"),
    match(3, "VfL Kirchheim", null),
  ];
  const schedule = [
    "TTC · Rückrunde",
    "Mo., 04.01.2027, 19:30 Uhr: TTC Linden – TTC (Auswärts)",
    "Mo., 11.01.2027, 19:30 Uhr: TTC – SV Adler (Heim)",
  ].join("\n");
  const writeText = vi.fn().mockRejectedValueOnce(new Error("denied"));
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
  await openMeeting();
  const copy = screen.getByRole("button", { name: messages.meeting.copy });
  click(copy);
  expect(await screen.findByLabelText(messages.meeting.schedule)).toHaveValue(
    schedule,
  );

  click(copy);
  await waitFor(() => expect(copy).toHaveTextContent(messages.meeting.copied));
  expect(writeText).toHaveBeenLastCalledWith(schedule);
});
