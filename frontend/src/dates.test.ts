import { expect, test } from "vitest";
import { formatLong, groupByMonth, groupByWeek, weekNumber } from "./dates";

test.each([
  ["2026-12-31", 53],
  ["2027-01-03", 53],
  ["2027-01-04", 1],
  ["2027-03-28", 12],
  ["2027-03-29", 13],
  ["2024-12-30", 1],
])("week of %s is %i", (day, week) => {
  expect(weekNumber(day)).toBe(week);
});

test("groups days by week and month", () => {
  const days = ["2027-01-29", "2027-02-01", "2027-02-05"];
  expect(groupByWeek(days)).toEqual([
    { key: "2027-01-25", days: ["2027-01-29"] },
    { key: "2027-02-01", days: ["2027-02-01", "2027-02-05"] },
  ]);
  expect(groupByMonth(days).map((month) => month.days.length)).toEqual([1, 2]);
});

test("formats days independently of the time zone", () => {
  expect(formatLong("2027-01-04")).toBe("Montag, 4. Januar");
});
