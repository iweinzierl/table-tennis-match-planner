import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { App } from "./App";
import type { HalfSeason, Player, Setup } from "./api";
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

// A small stand-in for the server.
let email: string | null;
let setup: Setup;
let failWith: number | undefined;
let requests: { method: string; path: string; body: unknown }[];

function respond(method: string, path: string, body: unknown): Response {
  if (failWith) return new Response(null, { status: failWith });
  switch (`${method} ${path}`) {
    case "GET /api/session":
      return Response.json({ email });
    case "POST /api/session":
      email = "coach@example.com";
      return new Response(null, { status: 204 });
    case "DELETE /api/session":
      email = null;
      return new Response(null, { status: 204 });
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
  failWith = undefined;
  requests = [];
  vi.stubGlobal("fetch", async (path: string, init: RequestInit) => {
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    requests.push({ method, path, body });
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
