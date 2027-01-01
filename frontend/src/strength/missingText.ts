import type { PlayerStatus, RankedDay } from "../api";
import { messages } from "../i18n";

const text = messages.strength;

/** Names the players who are missing on a match day. */
export function missingText(day: RankedDay, players: PlayerStatus[]): string {
  const names = players
    .filter(({ id }) => day.unavailable.includes(id))
    .map(({ name }) => name);
  if (names.length === 0) return text.category.full;
  const missing = names.length === 1 ? text.missing : text.missingMany;
  return missing(names.join(", "));
}
