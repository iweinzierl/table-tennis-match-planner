import { weekdayOf } from "../dates";
import { messages } from "../i18n";
import { WeekdaySelect } from "./WeekdaySelect";

type WeekdayFilterProps = {
  matchDays: string[];
  selected: number[];
  onChange: (selected: number[]) => void;
};

/** Offers the weekdays of the match days, unless there is only one. */
export function WeekdayFilter({ matchDays, ...select }: WeekdayFilterProps) {
  const options = [...new Set(matchDays.map(weekdayOf))].sort();
  if (options.length < 2) return null;
  return (
    <WeekdaySelect
      legend={messages.weekdayFilter}
      options={options}
      {...select}
    />
  );
}

/** Without a selection, every weekday matches. */
export const matchesWeekday = (day: string, selected: number[]) =>
  selected.length === 0 || selected.includes(weekdayOf(day));
