import shortlistIcon from "@material-symbols/svg-400/outlined/bookmark.svg";
import shortlistedIcon from "@material-symbols/svg-400/outlined/bookmark-fill.svg";
import expandIcon from "@material-symbols/svg-400/outlined/keyboard_arrow_down.svg";
import collapseIcon from "@material-symbols/svg-400/outlined/keyboard_arrow_up.svg";
import type { PlayerStatus, RankedDay } from "../api";
import { IconButton } from "../components/Button";
import { Icon } from "../components/Icon";
import { formatWeekday, weekNumber } from "../dates";
import { formatNumber, messages } from "../i18n";
import { categoryOf, categoryStyles } from "./categories";
import { DayDetails } from "./DayDetails";
import { missingText } from "./missingText";

const text = messages.strength;

type DayRowProps = {
  day: RankedDay;
  players: PlayerStatus[];
  isOpen: boolean;
  onToggle: () => void;
  isShortlisted: boolean;
  onShortlist: () => void;
};

export function DayRow({
  day,
  players,
  isOpen,
  onToggle,
  isShortlisted,
  onShortlist,
}: DayRowProps) {
  const available = players.length - day.unavailable.length;
  return (
    <li
      data-open={isOpen || undefined}
      className="rounded-lg border-2 border-transparent bg-surface-container-lowest shadow-card data-open:border-primary"
    >
      <div className="flex items-center">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-gutter-md rounded-lg p-gutter-md text-left hover:bg-surface-container-low"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-title-md">
              {formatWeekday(day.date)}
            </span>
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
        <IconButton
          icon={isShortlisted ? shortlistedIcon : shortlistIcon}
          label={text.shortlist(formatWeekday(day.date))}
          aria-pressed={isShortlisted}
          onClick={onShortlist}
        />
      </div>
      {isOpen && (
        <div className="px-gutter-md pb-gutter-md lg:hidden">
          <DayDetails day={day} players={players} />
        </div>
      )}
    </li>
  );
}
