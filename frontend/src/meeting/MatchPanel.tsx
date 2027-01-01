import { useState } from "react";
import { api, type Match, type Plan, type Strength } from "../api";
import { Button } from "../components/Button";
import { SelectField } from "../components/Field";
import { WeekdayFilter } from "../components/WeekdayFilter";
import {
  formatLong,
  formatMonth,
  formatWeekday,
  groupByMonth,
  weekNumber,
} from "../dates";
import { formatNumber, messages } from "../i18n";
import { missingText } from "../strength/missingText";
import { type CandidateFilter, freeDays } from "./candidates";
import { MatchForm } from "./MatchForm";
import type { Change } from "./usePlan";

const text = messages.meeting;

type MatchPanelProps = {
  match: Match;
  team: Strength;
  plan: Plan;
  pending: boolean;
  change: Change;
  onAgree: (date: string) => void;
  filter: CandidateFilter;
  onFilter: (filter: CandidateFilter) => void;
};

/** Agrees on a date for one match, and edits or removes the match. */
export function MatchPanel({
  match,
  team,
  plan,
  pending,
  change,
  onAgree,
  filter,
  onFilter,
}: MatchPanelProps) {
  const [mode, setMode] = useState<"dates" | "edit" | "remove">("dates");

  if (mode === "edit") {
    return (
      <MatchForm
        title={text.editMatch}
        initial={match}
        pending={pending}
        submitLabel={messages.form.save}
        onSubmit={async (details) => {
          if (await change(api.updateMatch(match.id, details)))
            setMode("dates");
        }}
        onCancel={() => setMode("dates")}
      />
    );
  }

  const days = freeDays(plan, team.ranking, filter);
  return (
    <div className="flex flex-col gap-gutter-md">
      <div>
        <p className="text-body-md text-on-surface-variant">
          {match.date
            ? text.currentDate(formatLong(match.date))
            : text.pickDate}
        </p>
        <div className="-ml-gutter-sm flex flex-wrap">
          {match.date && (
            <TextButton
              disabled={pending}
              onClick={() => change(api.setMatchDate(match.id, null))}
            >
              {text.clearDate}
            </TextButton>
          )}
          <TextButton onClick={() => setMode("edit")}>{text.edit}</TextButton>
          <TextButton onClick={() => setMode("remove")}>
            {text.remove}
          </TextButton>
        </div>
      </div>
      {mode === "remove" && (
        <div className="flex flex-col gap-gutter-sm rounded-md bg-surface-container-low p-gutter-md">
          <p className="text-body-md">{text.removeWarning(match.opponent)}</p>
          <div className="flex flex-wrap gap-gutter-sm">
            <Button
              disabled={pending}
              onClick={() => change(api.deleteMatch(match.id))}
            >
              {text.remove}
            </Button>
            <Button variant="secondary" onClick={() => setMode("dates")}>
              {text.cancel}
            </Button>
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-gutter-sm border-t border-outline-variant/40 pt-gutter-md">
        <SelectField
          label={text.mode.label}
          value={filter.onlyBest ? "best" : "all"}
          onChange={(event) =>
            onFilter({ ...filter, onlyBest: event.target.value === "best" })
          }
        >
          <option value="best">{text.mode.best}</option>
          <option value="all">{text.mode.all}</option>
        </SelectField>
        <SelectField
          label={text.month}
          value={filter.month}
          onChange={(event) =>
            onFilter({ ...filter, month: event.target.value })
          }
        >
          <option value="all">{messages.strength.allMonths}</option>
          {groupByMonth(team.matchDays).map(({ key }) => (
            <option key={key} value={key}>
              {formatMonth(`${key}-01`)}
            </option>
          ))}
        </SelectField>
      </div>
      <WeekdayFilter
        matchDays={team.matchDays}
        selected={filter.weekdays}
        onChange={(weekdays) => onFilter({ ...filter, weekdays })}
      />
      {days.length === 0 && (
        <p className="text-body-md text-on-surface-variant">
          {text.noCandidates}
        </p>
      )}
      <ul
        aria-label={text.candidates}
        className="flex max-h-[420px] flex-col gap-gutter-xs overflow-y-auto"
      >
        {days.map((day) => (
          <li
            key={day.date}
            className="flex items-center justify-between gap-gutter-sm rounded-md bg-surface-container-low p-gutter-sm"
          >
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-x-gutter-sm text-title-md">
                {formatWeekday(day.date)}
                {plan.shortlist.includes(day.date) && (
                  <span className="rounded-full bg-surface-variant px-gutter-sm py-0.5 text-label-md text-primary">
                    {text.shortlisted}
                  </span>
                )}
              </p>
              <p className="text-label-md font-normal text-on-surface-variant tabular-nums">
                {messages.editor.week(weekNumber(day.date))}
                {" · "}
                {day.strength === null
                  ? messages.strength.category.unplayable
                  : `${formatNumber(day.strength)} TTR`}
                {" · "}
                {missingText(day, team.players)}
                {day.unconfirmed.length > 0 && (
                  <span className="text-secondary">
                    {" · "}
                    {messages.strength.unconfirmed}
                  </span>
                )}
              </p>
            </div>
            <button
              type="button"
              disabled={pending}
              aria-label={text.agreeOn(formatWeekday(day.date))}
              onClick={() => onAgree(day.date)}
              className="min-h-11 shrink-0 rounded-full border border-outline-variant bg-surface-container-lowest px-gutter-md text-label-md text-primary transition-colors hover:bg-primary hover:text-on-primary disabled:opacity-60"
            >
              {text.agree}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

type TextButtonProps = {
  disabled?: boolean;
  onClick: () => void;
  children: string;
};

function TextButton(props: TextButtonProps) {
  return (
    <button
      type="button"
      className="min-h-11 rounded-full px-gutter-sm text-label-lg text-primary hover:bg-surface-container-low disabled:opacity-60"
      {...props}
    />
  );
}
