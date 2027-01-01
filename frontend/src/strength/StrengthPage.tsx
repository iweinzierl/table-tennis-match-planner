import { useState } from "react";
import { api, type Strength } from "../api";
import { Alert } from "../components/Alert";
import { SelectField } from "../components/Field";
import { IncompleteSetup } from "../components/IncompleteSetup";
import { Loaded } from "../components/Loaded";
import { PageTitle } from "../components/Page";
import { matchesWeekday, WeekdayFilter } from "../components/WeekdayFilter";
import { formatMonth, groupByMonth } from "../dates";
import { formatNumber, messages } from "../i18n";
import { usePlan } from "../meeting/usePlan";
import { type Category, categoryOf } from "./categories";
import { DayDetails } from "./DayDetails";
import { DayRow } from "./DayRow";

const text = messages.strength;

type StrengthPageProps = { onSessionEnd: () => void };

/** Shows the coach all match days, ranked by the strength of the team. */
export function StrengthPage({ onSessionEnd }: StrengthPageProps) {
  return (
    <Loaded load={api.strength} onSessionEnd={onSessionEnd}>
      {(team) =>
        team.matchDays.length === 0 || team.players.length === 0 ? (
          <IncompleteSetup title={text.title} />
        ) : (
          <StrengthOverview team={team} onSessionEnd={onSessionEnd} />
        )
      }
    </Loaded>
  );
}

type Filter = Category | "all" | "shortlisted";

function StrengthOverview({
  team,
  onSessionEnd,
}: StrengthPageProps & { team: Strength }) {
  const { plan, error, change } = usePlan(team, onSessionEnd);
  const [filter, setFilter] = useState<Filter>("all");
  const [month, setMonth] = useState("all");
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [byDate, setByDate] = useState(false);
  // undefined: the coach has not chosen yet. null: closed by the coach.
  const [selected, setSelected] = useState<string | null>();

  const isShortlisted = (day: string) => plan.shortlist.includes(day);
  const days = team.ranking.filter(
    (day) =>
      (filter === "all" ||
        (filter === "shortlisted"
          ? isShortlisted(day.date)
          : categoryOf(day) === filter)) &&
      (month === "all" || day.date.startsWith(month)) &&
      matchesWeekday(day.date, weekdays),
  );
  if (byDate) days.sort((a, b) => a.date.localeCompare(b.date));

  const open =
    selected === null
      ? undefined
      : (days.find(({ date }) => date === selected) ?? days[0]);
  const unconfirmed = team.players.filter(
    ({ response }) => !response || response.outdated,
  );

  return (
    <div className="flex flex-col gap-gutter-lg">
      <PageTitle title={text.title}>
        <p className="text-label-lg text-primary">
          {team.teamName} · {team.halfSeason?.name}
        </p>
        <p className="mt-gutter-sm">{text.text(team.lineupSize)}</p>
        {unconfirmed.length > 0 && (
          <p className="mt-gutter-sm text-body-md">
            {text.unconfirmedPlayers(
              unconfirmed.map(({ name }) => name).join(", "),
            )}
          </p>
        )}
      </PageTitle>
      <Summary team={team} />
      <div className="grid grid-cols-2 items-end gap-gutter-sm rounded-lg bg-surface-container-lowest p-gutter-md shadow-card *:first:col-span-2 sm:grid-cols-3 sm:gap-gutter-md sm:*:first:col-span-1">
        <SelectField
          label={text.filter}
          value={filter}
          onChange={(event) => setFilter(event.target.value as Filter)}
        >
          <option value="all">{text.all}</option>
          <option value="shortlisted">{text.shortlisted}</option>
          {Object.entries(text.category).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={text.month}
          value={month}
          onChange={(event) => setMonth(event.target.value)}
        >
          <option value="all">{text.allMonths}</option>
          {groupByMonth(team.matchDays).map(({ key }) => (
            <option key={key} value={key}>
              {formatMonth(`${key}-01`)}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={text.sort}
          value={byDate ? "date" : "strength"}
          onChange={(event) => setByDate(event.target.value === "date")}
        >
          <option value="strength">{text.byStrength}</option>
          <option value="date">{text.byDate}</option>
        </SelectField>
        <div className="col-span-full empty:hidden">
          <WeekdayFilter
            matchDays={team.matchDays}
            selected={weekdays}
            onChange={setWeekdays}
          />
        </div>
      </div>

      <div className="grid items-start gap-gutter-lg lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="ranking"
          className="flex flex-col gap-gutter-sm"
        >
          <h2
            id="ranking"
            aria-live="polite"
            className="font-headline text-title-lg"
          >
            {text.list(days.length)}
          </h2>
          {error && <Alert>{error}</Alert>}
          {days.length === 0 && (
            <p className="text-body-lg text-on-surface-variant">
              {text.noMatch}
            </p>
          )}
          <ol className="flex flex-col gap-gutter-sm">
            {days.map((day) => (
              <DayRow
                key={day.date}
                day={day}
                players={team.players}
                isOpen={day === open}
                onToggle={() => setSelected(day === open ? null : day.date)}
                isShortlisted={isShortlisted(day.date)}
                onShortlist={() =>
                  change(api.setShortlisted(day.date, !isShortlisted(day.date)))
                }
              />
            ))}
          </ol>
        </section>
        {/* Small screens show the details inside the list instead. */}
        <aside className="sticky top-24 hidden rounded-lg bg-surface-container-lowest p-gutter-lg shadow-card lg:block">
          {open ? (
            <DayDetails day={open} players={team.players} showTitle />
          ) : (
            <p className="text-body-lg text-on-surface-variant">
              {text.select}
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}

function Summary({ team }: { team: Strength }) {
  const daysOf = (category: Category) =>
    team.ranking.filter((day) => categoryOf(day) === category);
  const full = daysOf("full");
  const reduced = daysOf("reduced");
  // The ranking is sorted, so the last of these days is the weakest.
  const best = full[0]?.strength;
  const weakest = reduced.at(-1)?.strength;

  const cards = [
    {
      category: "full",
      count: full.length,
      hint: best && text.best(formatNumber(best)),
    },
    {
      category: "reduced",
      count: reduced.length,
      hint: weakest && text.weakest(formatNumber(weakest)),
    },
    {
      category: "unplayable",
      count: daysOf("unplayable").length,
      hint: text.tooFew(team.lineupSize),
    },
  ] as const;

  return (
    <section
      aria-label={text.summary}
      className="grid grid-cols-3 gap-gutter-sm md:gap-gutter-md"
    >
      {cards.map(({ category, count, hint }) => (
        <div
          key={category}
          className="flex min-w-0 flex-col gap-gutter-xs rounded-lg bg-surface-container-lowest p-gutter-sm shadow-card md:p-gutter-lg"
        >
          <h2 className="text-label-md text-on-surface-variant">
            {text.category[category]}
          </h2>
          <p className="font-headline text-headline-md tabular-nums">
            {text.days(count)}
          </p>
          {hint && (
            <p className="text-label-md font-normal text-on-surface-variant">
              {hint}
            </p>
          )}
        </div>
      ))}
    </section>
  );
}
