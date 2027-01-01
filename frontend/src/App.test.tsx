import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { App } from "./App";
import { messages } from "./i18n";

function stubHealth(result: Promise<Response>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => result),
  );
}

test("shows that the connection is being checked", () => {
  stubHealth(new Promise(() => {}));
  render(<App />);
  expect(screen.getByRole("status")).toHaveTextContent(messages.status.loading);
});

test("shows that app and database are reachable", async () => {
  stubHealth(Promise.resolve(new Response(null, { status: 200 })));
  render(<App />);
  expect(await screen.findByText(messages.status.ok)).toBeVisible();
});

test("shows an error when the database is down", async () => {
  stubHealth(Promise.resolve(new Response(null, { status: 503 })));
  render(<App />);
  expect(await screen.findByText(messages.status.error)).toBeVisible();
});

test("shows an error when the server does not answer", async () => {
  stubHealth(Promise.reject(new TypeError("Failed to fetch")));
  render(<App />);
  expect(await screen.findByText(messages.status.error)).toBeVisible();
});
