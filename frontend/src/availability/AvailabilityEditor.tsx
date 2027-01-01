import checkIcon from "@material-symbols/svg-400/outlined/check.svg";
import availableIcon from "@material-symbols/svg-400/outlined/check_circle.svg";
import unavailableIcon from "@material-symbols/svg-400/outlined/event_busy.svg";
import { type PointerEvent, type SubmitEvent, useRef, useState } from "react";
import type { Answer, PlayerResponse } from "../api";
import { Alert } from "../components/Alert";
import { Button } from "../components/Button";
import { TextField } from "../components/Field";
import { Icon } from "../components/Icon";
import {
  dayOfMonth,
  formatLong,
  formatMonth,
  formatNumeric,
  formatShort,
  groupByMonth,
  groupByWeek,
  weekdayOf,
  weekNumber,
} from "../dates";
import { messages } from "../i18n";

const text = messages.editor;
const { weekdayNames, weekdayShort } = messages.halfSeason;

type AvailabilityEditorProps = {
  matchDays: string[];
  response: PlayerResponse | null;
  save: (answer: Answer) => Promise<void>;
};

/** Marks the match days on which one player cannot play. */
export function AvailabilityEditor({
  matchDays,
  response,
  save,
}: AvailabilityEditorProps) {
  const [unavailable, setUnavailable] = useState<ReadonlySet<string>>(
    () => new Set(response?.unavailable),
  );
  const [note, setNote] = useState(response?.note ?? "");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const marked = matchDays.filter((day) => unavailable.has(day));
  const isSaved =
    response !== null &&
    !response.outdated &&
    response.note === note.trim() &&
    response.unavailable.join() === marked.join();

  function mark(days: string[], isUnavailable: boolean) {
    setUnavailable((previous) => {
      const next = new Set(previous);
      for (const day of days) {
        if (isUnavailable) next.add(day);
        else next.delete(day);
      }
      return next;
    });
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    setPending(true);
    setFailed(false);
    try {
      await save({ note, unavailable: marked });
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  let status = isSaved ? messages.form.saved : text.unsaved;
  if (pending) status = messages.form.saving;

  return (
    <form
      onSubmit={submit}
      // The bottom padding keeps the last input clear of the fixed bar.
      className="grid items-start gap-gutter-lg pb-24 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:pb-0"
    >
      <div className="flex flex-col gap-gutter-md">
        {response?.outdated && <Alert>{text.outdated}</Alert>}
        <Presets matchDays={matchDays} unavailable={unavailable} mark={mark} />
        <WeekList matchDays={matchDays} unavailable={unavailable} mark={mark} />
      </div>
      <div className="flex flex-col gap-gutter-lg lg:sticky lg:top-24">
        <Calendar matchDays={matchDays} unavailable={unavailable} mark={mark} />
        <div className="flex flex-col gap-gutter-md rounded-lg bg-surface-container-lowest p-gutter-md shadow-card md:p-gutter-lg">
          <TextField
            label={text.note}
            placeholder={text.notePlaceholder}
            maxLength={300}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          {failed && <Alert>{messages.form.failed}</Alert>}
          <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-gutter-md border-t border-outline-variant/40 bg-surface-container-lowest px-gutter-md py-gutter-sm lg:static lg:border-0 lg:p-0">
            <div>
              <p className="text-title-md tabular-nums">
                {text.count(matchDays.length - marked.length, matchDays.length)}
              </p>
              <p
                role="status"
                className={`text-body-md ${failed ? "text-error" : "text-on-surface-variant"}`}
              >
                {status}
              </p>
            </div>
            <Button type="submit" disabled={pending} className="shrink-0">
              <Icon src={checkIcon} />
              {text.save}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}

type DaysProps = {
  matchDays: string[];
  unavailable: ReadonlySet<string>;
  mark: (days: string[], isUnavailable: boolean) => void;
};

function Presets({ matchDays, unavailable, mark }: DaysProps) {
  const weekdays = [...new Set(matchDays.map(weekdayOf))].sort();
  const chip =
    "min-h-11 rounded-full px-gutter-md text-label-lg shadow-sm transition-colors aria-pressed:bg-secondary aria-pressed:text-on-secondary bg-surface-container-lowest hover:bg-surface-variant";
  return (
    <fieldset className="flex flex-wrap gap-gutter-sm">
      <legend className="sr-only">{text.presets}</legend>
      {weekdays.length > 1 &&
        weekdays.map((weekday) => {
          const days = matchDays.filter((day) => weekdayOf(day) === weekday);
          const allMarked = days.every((day) => unavailable.has(day));
          return (
            <button
              key={weekday}
              type="button"
              aria-pressed={allMarked}
              className={chip}
              onClick={() => mark(days, !allMarked)}
            >
              {text.allOf(weekdayNames[weekday - 1] ?? "")}
            </button>
          );
        })}
      <button
        type="button"
        className="min-h-11 px-gutter-sm text-label-lg text-primary disabled:opacity-40"
        disabled={!matchDays.some((day) => unavailable.has(day))}
        onClick={() => mark(matchDays, false)}
      >
        {text.clear}
      </button>
    </fieldset>
  );
}

function WeekList({ matchDays, unavailable, mark }: DaysProps) {
  // Dragging with the mouse gives all days the state that the first one gets.
  const dragStart = useRef<{ day: string; isUnavailable: boolean }>(null);

  function startDrag(day: string) {
    dragStart.current = { day, isUnavailable: !unavailable.has(day) };
  }

  function continueDrag(event: PointerEvent, day: string) {
    const start = dragStart.current;
    const isDragging = event.pointerType === "mouse" && event.buttons === 1;
    if (!isDragging || !start || start.day === day) return;
    mark([start.day, day], start.isUnavailable);
  }

  return (
    <section
      aria-labelledby="match-days"
      className="flex select-none flex-col gap-gutter-sm"
    >
      <div className="flex items-baseline justify-between">
        <h2 id="match-days" className="font-headline text-title-lg">
          {text.list}
        </h2>
        <p className="hidden text-body-md text-on-surface-variant lg:block">
          {text.dragHint}
        </p>
      </div>
      {groupByWeek(matchDays).map(({ key, days }) => (
        <div
          key={key}
          className="flex flex-col gap-gutter-sm rounded-lg bg-surface-container-lowest p-gutter-sm shadow-card md:p-gutter-md"
        >
          <h3 className="flex items-baseline justify-between px-gutter-xs text-label-lg">
            {text.week(weekNumber(key))}
            <span className="font-mono text-mono-md text-on-surface-variant">
              {formatRange(days)}
            </span>
          </h3>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-gutter-xs">
            {days.map((day) => {
              const isUnavailable = unavailable.has(day);
              return (
                <button
                  key={day}
                  type="button"
                  data-unavailable={isUnavailable || undefined}
                  aria-label={dayLabel(day, isUnavailable)}
                  className="flex min-h-11 items-center justify-between rounded-md bg-surface-container-low px-1.5 font-mono text-mono-md tabular-nums transition-colors hover:bg-surface-variant data-unavailable:bg-secondary data-unavailable:text-on-secondary"
                  onClick={() => mark([day], !isUnavailable)}
                  onPointerDown={() => startDrag(day)}
                  onPointerEnter={(event) => continueDrag(event, day)}
                >
                  {weekdayShort[weekdayOf(day) - 1]} {formatNumeric(day)}
                  <Icon
                    src={isUnavailable ? unavailableIcon : availableIcon}
                    className="size-4"
                  />
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}

function formatRange(days: string[]): string {
  const [first = "", last = first] = [days.at(0), days.at(-1)];
  if (first === last) return formatShort(first);
  return `${formatShort(first)} – ${formatShort(last)}`;
}

const dayLabel = (day: string, isUnavailable: boolean) =>
  `${formatLong(day)}: ${isUnavailable ? text.unavailable : text.available}`;

/** Compact view of the whole half-season. Small screens have no room for it. */
function Calendar({ matchDays, unavailable, mark }: DaysProps) {
  return (
    <section
      aria-labelledby="calendar"
      className="hidden flex-col gap-gutter-md rounded-lg bg-surface-container-lowest p-gutter-lg shadow-card lg:flex"
    >
      <div className="flex items-center justify-between">
        <h2 id="calendar" className="font-headline text-title-lg">
          {text.calendar}
        </h2>
        <p className="flex items-center gap-gutter-sm text-label-md text-on-surface-variant">
          <span className="size-2.5 rounded-full bg-surface-variant" />
          {text.available}
          <span className="size-2.5 rounded-full bg-secondary" />
          {text.unavailable}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-gutter-md">
        {groupByMonth(matchDays).map(({ key, days }) => (
          <div
            key={key}
            className="flex flex-col gap-gutter-xs rounded-md bg-surface-container-low p-gutter-sm"
          >
            <h3 className="text-label-md">{formatMonth(`${key}-01`)}</h3>
            <div className="grid grid-cols-5 gap-gutter-xs">
              {days.map((day) => {
                const isUnavailable = unavailable.has(day);
                return (
                  <button
                    key={day}
                    type="button"
                    data-unavailable={isUnavailable || undefined}
                    aria-label={dayLabel(day, isUnavailable)}
                    className="rounded-sm bg-surface-variant py-gutter-xs text-center font-mono text-mono-md text-primary tabular-nums data-unavailable:bg-secondary data-unavailable:text-on-secondary"
                    onClick={() => mark([day], !isUnavailable)}
                  >
                    {dayOfMonth(day)}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
