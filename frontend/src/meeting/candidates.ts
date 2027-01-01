import type { Plan, RankedDay } from "../api";

const bestCount = 10;

/** The free match days to offer. Shortlisted days come first, the
 * others follow by strength. */
export function freeDays(
  plan: Plan,
  ranking: RankedDay[],
  { onlyBest, month }: { onlyBest: boolean; month: string },
): RankedDay[] {
  const free = ranking.filter(
    ({ date }) =>
      (month === "all" || date.startsWith(month)) &&
      !plan.matches.some((other) => other.date === date),
  );
  const isShortlisted = ({ date }: RankedDay) => plan.shortlist.includes(date);
  const shortlisted = free.filter(isShortlisted);
  const others = free.filter((day) => !isShortlisted(day));
  if (!onlyBest) return [...shortlisted, ...others];
  const playable = others.filter(({ strength }) => strength !== null);
  return [...shortlisted, ...playable.slice(0, bestCount)];
}
