import expandIcon from "@material-symbols/svg-400/outlined/keyboard_arrow_down.svg";
import collapseIcon from "@material-symbols/svg-400/outlined/keyboard_arrow_up.svg";
import type { ReactNode } from "react";
import type { Match, RankedDay } from "../api";
import { Icon } from "../components/Icon";
import { formatWeekday } from "../dates";
import { formatNumber, messages } from "../i18n";
import { categoryOf, categoryStyles } from "../strength/categories";

const text = messages.meeting;

type MatchCardProps = {
  match: Match;
  /** The agreed day, unless it is no match day any more. */
  day: RankedDay | undefined;
  playerCount: number;
  isOpen: boolean;
  onToggle: () => void;
  /** Shown inside the open card on small screens. */
  children: ReactNode;
};

export function MatchCard({
  match,
  day,
  playerCount,
  isOpen,
  onToggle,
  children,
}: MatchCardProps) {
  return (
    <li
      data-open={isOpen || undefined}
      className="rounded-lg border-2 border-transparent bg-surface-container-lowest shadow-card data-open:border-primary"
    >
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        className="flex w-full items-center gap-gutter-sm rounded-lg p-gutter-md text-left hover:bg-surface-container-low"
      >
        <span className="min-w-0 flex-1">
          <span
            className={`inline-block rounded-full px-gutter-sm py-0.5 text-label-md ${match.isHome ? "bg-surface-variant text-primary" : "bg-surface-container text-on-surface-variant"}`}
          >
            {match.isHome ? text.home : text.away} · {text.clock(match.time)}
          </span>
          <span className="block hyphens-auto break-words font-headline text-title-lg">
            {match.opponent}
          </span>
          {match.note && (
            <span className="block break-words text-body-md text-on-surface-variant">
              {match.note}
            </span>
          )}
        </span>
        <span className="flex max-w-[45%] shrink-0 flex-col items-end gap-gutter-xs text-right">
          {match.date ? (
            <>
              <span className="text-title-md">{formatWeekday(match.date)}</span>
              <DayBadge day={day} playerCount={playerCount} />
            </>
          ) : (
            <span className="rounded-full bg-error-container px-gutter-sm py-gutter-xs text-label-md text-on-error-container">
              {text.needsDate}
            </span>
          )}
        </span>
        <Icon
          src={isOpen ? collapseIcon : expandIcon}
          className="size-5 lg:hidden"
        />
      </button>
      {isOpen && (
        <div className="px-gutter-md pb-gutter-md lg:hidden">{children}</div>
      )}
    </li>
  );
}

type DayBadgeProps = { day: RankedDay | undefined; playerCount: number };

function DayBadge({ day, playerCount }: DayBadgeProps) {
  if (!day)
    return (
      <span className="text-label-md text-secondary">{text.notPossible}</span>
    );
  const strength =
    day.strength === null
      ? messages.strength.category.unplayable
      : `${formatNumber(day.strength)} TTR`;
  return (
    <span
      className={`rounded-full px-gutter-sm py-0.5 text-label-md tabular-nums ${categoryStyles[categoryOf(day)]}`}
    >
      {playerCount - day.unavailable.length}/{playerCount} · {strength}
    </span>
  );
}
