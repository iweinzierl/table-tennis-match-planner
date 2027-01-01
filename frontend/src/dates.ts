import { locale } from "./i18n";

// Calendar days are strings like "2027-01-31". They are calculated in UTC, so
// that neither the time zone nor daylight saving time can shift them.

const dayLength = 24 * 60 * 60 * 1000;

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);

function formatter(options: Intl.DateTimeFormatOptions) {
  const format = new Intl.DateTimeFormat(locale, {
    ...options,
    timeZone: "UTC",
  });
  return (day: string) => format.format(toDate(day));
}

/** "4. Jan." */
export const formatShort = formatter({ day: "numeric", month: "short" });
/** "Montag, 4. Januar" */
export const formatLong = formatter({
  weekday: "long",
  day: "numeric",
  month: "long",
});
/** "Mo., 4. Januar" */
export const formatWeekday = formatter({
  weekday: "short",
  day: "numeric",
  month: "long",
});
/** "04.01." */
export const formatNumeric = formatter({ day: "2-digit", month: "2-digit" });
/** "Mo., 04.01.2027" */
export const formatFull = formatter({
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
/** "Januar" */
export const formatMonth = formatter({ month: "long" });

/** The day of a point in time where the user is: "1. Januar" */
export const formatMoment = (moment: string) =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "long" }).format(
    new Date(moment),
  );

/** 1 for Monday to 7 for Sunday. */
export const weekdayOf = (day: string) => toDate(day).getUTCDay() || 7;

export const dayOfMonth = (day: string) => Number(day.slice(8));

const addDays = (day: string, count: number) =>
  toDay(new Date(toDate(day).getTime() + count * dayLength));

/** ISO week number. A week belongs to the year that contains its Thursday. */
export function weekNumber(day: string): number {
  const thursday = toDate(addDays(day, 4 - weekdayOf(day)));
  const newYear = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  return Math.floor((thursday.getTime() - newYear) / dayLength / 7) + 1;
}

export type DayGroup = { key: string; days: string[] };

function groupBy(days: string[], keyOf: (day: string) => string): DayGroup[] {
  const groups = new Map<string, string[]>();
  for (const day of days) {
    const key = keyOf(day);
    groups.set(key, [...(groups.get(key) ?? []), day]);
  }
  return [...groups].map(([key, group]) => ({ key, days: group }));
}

/** The key of each group is the Monday of its week. */
export const groupByWeek = (days: string[]) =>
  groupBy(days, (day) => addDays(day, 1 - weekdayOf(day)));

export const groupByMonth = (days: string[]) =>
  groupBy(days, (day) => day.slice(0, 7));
