import type { Plan, RankedDay } from "../api";
import { matchesWeekday } from "../components/WeekdayFilter";

const bestCount = 10;

export type CandidateFilter = {
  onlyBest: boolean;
  /** YYYY-MM, or "all". */
  month: string;
  /** Empty for all weekdays. */
  weekdays: number[];
};

/** The free match days to offer. Shortlisted days come first, the
 * others follow by strength. */
export function freeDays(
  plan: Plan,
  ranking: RankedDay[],
  { onlyBest, month, weekdays }: CandidateFilter,
): RankedDay[] {
  const free = ranking.filter(
    ({ date }) =>
      (month === "all" || date.startsWith(month)) &&
      matchesWeekday(date, weekdays) &&
      !plan.matches.some((other) => other.date === date),
  );
  const isShortlisted = ({ date }: RankedDay) => plan.shortlist.includes(date);
  const shortlisted = free.filter(isShortlisted);
  const others = free.filter((day) => !isShortlisted(day));
  if (!onlyBest) return [...shortlisted, ...others];
  const playable = others.filter(({ strength }) => strength !== null);
  return [...shortlisted, ...playable.slice(0, bestCount)];
}
