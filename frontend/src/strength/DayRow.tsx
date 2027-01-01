import expandIcon from "@material-symbols/svg-400/outlined/keyboard_arrow_down.svg";
import collapseIcon from "@material-symbols/svg-400/outlined/keyboard_arrow_up.svg";
import type { PlayerStatus, RankedDay } from "../api";
import { Icon } from "../components/Icon";
import { formatWeekday, weekNumber } from "../dates";
import { formatNumber, messages } from "../i18n";
import { categoryOf, categoryStyles } from "./categories";
import { DayDetails } from "./DayDetails";

const text = messages.strength;

type DayRowProps = {
  day: RankedDay;
  players: PlayerStatus[];
  isOpen: boolean;
  onToggle: () => void;
};

export function DayRow({ day, players, isOpen, onToggle }: DayRowProps) {
  const available = players.length - day.unavailable.length;
  return (
    <li
      data-open={isOpen || undefined}
      className="rounded-lg border-2 border-transparent bg-surface-container-lowest shadow-card data-open:border-primary"
    >
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        className="flex w-full items-center gap-gutter-md rounded-lg p-gutter-md text-left hover:bg-surface-container-low"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-title-md">{formatWeekday(day.date)}</span>
          <span className="block text-body-md text-on-surface-variant">
            {messages.editor.week(weekNumber(day.date))}
            {" · "}
            {missingText(day, players)}
          </span>
          {day.unconfirmed.length > 0 && (
            <span className="block text-body-md text-secondary">
              {text.unconfirmed}
            </span>
          )}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-gutter-xs">
          {day.strength === null ? (
            <span className="text-label-md">{text.category.unplayable}</span>
          ) : (
            <span className="font-mono text-title-md tabular-nums">
              {formatNumber(day.strength)}
            </span>
          )}
          <span
            className={`rounded-full px-gutter-sm py-0.5 text-label-md tabular-nums ${categoryStyles[categoryOf(day)]}`}
          >
            <span aria-hidden="true">
              {available}/{players.length}
            </span>
            <span className="sr-only">
              {text.available(available, players.length)}
            </span>
          </span>
        </span>
        <Icon
          src={isOpen ? collapseIcon : expandIcon}
          className="size-5 lg:hidden"
        />
      </button>
      {isOpen && (
        <div className="px-gutter-md pb-gutter-md lg:hidden">
          <DayDetails day={day} players={players} />
        </div>
      )}
    </li>
  );
}

function missingText(day: RankedDay, players: PlayerStatus[]): string {
  const names = players
    .filter(({ id }) => day.unavailable.includes(id))
    .map(({ name }) => name);
  if (names.length === 0) return text.category.full;
  const missing = names.length === 1 ? text.missing : text.missingMany;
  return missing(names.join(", "));
}
