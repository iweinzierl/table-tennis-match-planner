import addIcon from "@material-symbols/svg-400/outlined/add.svg";
import calendarIcon from "@material-symbols/svg-400/outlined/calendar_month.svg";
import removeIcon from "@material-symbols/svg-400/outlined/delete.svg";
import { useState } from "react";
import { api, type BlockedPeriod, type HalfSeason } from "../api";
import { Button, IconButton } from "../components/Button";
import { TextField } from "../components/Field";
import { Icon } from "../components/Icon";
import { messages } from "../i18n";
import { changeRow, type Row, toRow } from "./rows";
import { SectionForm, type SectionProps } from "./SectionForm";

const text = messages.halfSeason;
const maxBlockedPeriods = 30;

type Draft = Omit<HalfSeason, "blockedPeriods"> & {
  blockedPeriods: Row<BlockedPeriod>[];
};

const emptyPeriod: BlockedPeriod = { name: "", startsOn: "", endsOn: "" };

function toDraft(halfSeason: HalfSeason | null): Draft {
  if (!halfSeason) return { ...emptyPeriod, weekdays: [], blockedPeriods: [] };
  return {
    ...halfSeason,
    blockedPeriods: halfSeason.blockedPeriods.map(toRow),
  };
}

export function HalfSeasonForm({
  halfSeason,
  matchDayCount,
  ...shared
}: SectionProps & { halfSeason: HalfSeason | null; matchDayCount: number }) {
  const [draft, setDraft] = useState(() => toDraft(halfSeason));
  const change = (part: Partial<Draft>) => setDraft({ ...draft, ...part });
  const changePeriod = (key: string, part: Partial<BlockedPeriod>) =>
    change({ blockedPeriods: changeRow(draft.blockedPeriods, key, part) });

  function toggleWeekday(day: number) {
    const weekdays = draft.weekdays.includes(day)
      ? draft.weekdays.filter((other) => other !== day)
      : [...draft.weekdays, day];
    change({ weekdays });
  }

  function validate() {
    if (draft.weekdays.length === 0) return text.weekdayRequired;
    // Dates in the form YYYY-MM-DD sort like text.
    const reversed = [draft, ...draft.blockedPeriods].some(
      (period) => period.endsOn < period.startsOn,
    );
    return reversed ? text.endBeforeStart : undefined;
  }

  return (
    <SectionForm
      title={text.title}
      value={draft}
      validate={validate}
      save={() =>
        api.saveHalfSeason({
          ...draft,
          blockedPeriods: draft.blockedPeriods.map(
            ({ name, startsOn, endsOn }) => ({ name, startsOn, endsOn }),
          ),
        })
      }
      {...shared}
    >
      <div className="grid gap-gutter-md sm:grid-cols-2 md:grid-cols-[minmax(0,1fr)_11rem_11rem]">
        <div className="sm:col-span-2 md:col-span-1">
          <TextField
            label={text.name}
            placeholder={text.namePlaceholder}
            required
            value={draft.name}
            onChange={(event) => change({ name: event.target.value })}
          />
        </div>
        <DateFields period={draft} onChange={change} />
      </div>

      <fieldset>
        <legend className="mb-gutter-xs text-label-lg text-on-surface-variant">
          {text.weekdays}
        </legend>
        <div className="flex flex-wrap gap-gutter-sm">
          {text.weekdayShort.map((short, index) => (
            <label
              key={short}
              className="relative flex h-11 min-w-11 cursor-pointer items-center justify-center rounded-full border border-outline-variant px-gutter-sm text-label-lg has-checked:border-primary has-checked:bg-primary has-checked:text-on-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
            >
              <input
                type="checkbox"
                className="sr-only"
                aria-label={text.weekdayNames[index]}
                checked={draft.weekdays.includes(index + 1)}
                onChange={() => toggleWeekday(index + 1)}
              />
              {short}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col items-start gap-gutter-md">
        <h3 className="text-title-md">{text.blockedPeriods}</h3>
        {draft.blockedPeriods.length === 0 && (
          <p className="text-body-md text-on-surface-variant">
            {text.noBlockedPeriods}
          </p>
        )}
        {draft.blockedPeriods.map((period, index) => (
          <fieldset
            key={period.key}
            className="w-full min-w-0 border-b border-outline-variant/40 pb-gutter-md"
          >
            <legend className="sr-only">{text.blockedPeriod(index + 1)}</legend>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-gutter-sm md:grid-cols-[minmax(0,1fr)_22.5rem_auto]">
              <TextField
                label={text.blockedName}
                required
                value={period.name}
                onChange={(event) =>
                  changePeriod(period.key, { name: event.target.value })
                }
              />
              <div className="md:order-last">
                <IconButton
                  icon={removeIcon}
                  label={text.removeBlockedPeriod(
                    period.name.trim() || text.blockedPeriod(index + 1),
                  )}
                  onClick={() =>
                    change({
                      blockedPeriods: draft.blockedPeriods.filter(
                        (other) => other.key !== period.key,
                      ),
                    })
                  }
                />
              </div>
              <div className="col-span-2 grid gap-gutter-sm min-[360px]:grid-cols-2 md:col-span-1">
                <DateFields
                  period={period}
                  onChange={(part) => changePeriod(period.key, part)}
                />
              </div>
            </div>
          </fieldset>
        ))}
        {draft.blockedPeriods.length < maxBlockedPeriods && (
          <Button
            variant="secondary"
            onClick={() =>
              change({
                blockedPeriods: [...draft.blockedPeriods, toRow(emptyPeriod)],
              })
            }
          >
            <Icon src={addIcon} />
            {text.addBlockedPeriod}
          </Button>
        )}
      </div>

      {halfSeason && (
        <p className="inline-flex items-center gap-gutter-sm self-start rounded-full bg-surface-variant px-gutter-md py-gutter-sm text-label-lg text-primary">
          <Icon src={calendarIcon} />
          {text.matchDays(matchDayCount)}
        </p>
      )}
    </SectionForm>
  );
}

type DateFieldsProps = {
  period: { startsOn: string; endsOn: string };
  onChange: (part: { startsOn?: string; endsOn?: string }) => void;
};

function DateFields({ period, onChange }: DateFieldsProps) {
  return (
    <>
      <TextField
        label={text.startsOn}
        type="date"
        required
        value={period.startsOn}
        onChange={(event) => onChange({ startsOn: event.target.value })}
      />
      <TextField
        label={text.endsOn}
        type="date"
        required
        value={period.endsOn}
        onChange={(event) => onChange({ endsOn: event.target.value })}
      />
    </>
  );
}
