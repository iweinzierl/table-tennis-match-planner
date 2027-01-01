import { messages } from "../i18n";

const text = messages.halfSeason;

type WeekdaySelectProps = {
  legend: string;
  /** The weekdays on offer, 1 for Monday to 7 for Sunday. */
  options?: number[];
  selected: number[];
  onChange: (selected: number[]) => void;
};

/** Selects any number of weekdays. */
export function WeekdaySelect({
  legend,
  options = [1, 2, 3, 4, 5, 6, 7],
  selected,
  onChange,
}: WeekdaySelectProps) {
  const toggle = (weekday: number) =>
    onChange(
      selected.includes(weekday)
        ? selected.filter((other) => other !== weekday)
        : [...selected, weekday],
    );

  return (
    <fieldset className="min-w-0">
      <legend className="mb-gutter-xs text-label-lg text-on-surface-variant">
        {legend}
      </legend>
      <div className="flex flex-wrap gap-gutter-sm">
        {options.map((weekday) => (
          <label
            key={weekday}
            className="relative flex h-11 min-w-11 cursor-pointer items-center justify-center rounded-full border border-outline-variant px-gutter-sm text-label-lg has-checked:border-primary has-checked:bg-primary has-checked:text-on-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
          >
            <input
              type="checkbox"
              className="sr-only"
              aria-label={text.weekdayNames[weekday - 1]}
              checked={selected.includes(weekday)}
              onChange={() => toggle(weekday)}
            />
            {text.weekdayShort[weekday - 1]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
