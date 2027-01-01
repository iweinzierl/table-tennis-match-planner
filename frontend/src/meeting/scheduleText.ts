import type { Match } from "../api";
import { formatFull } from "../dates";
import { messages } from "../i18n";

const text = messages.meeting;

/** The agreed matches by date, one per line. The home team comes first. */
export function scheduleText(
  title: string,
  teamName: string,
  matches: Match[],
): string {
  const lines = matches
    .flatMap((match) => (match.date ? [{ ...match, date: match.date }] : []))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(({ date, time, opponent, isHome }) => {
      const teams = isHome ? [teamName, opponent] : [opponent, teamName];
      const venue = isHome ? text.home : text.away;
      return `${formatFull(date)}, ${text.clock(time)}: ${teams.join(" – ")} (${venue})`;
    });
  return [title, ...lines].join("\n");
}
