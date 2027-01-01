import addIcon from "@material-symbols/svg-400/outlined/add.svg";
import { useState } from "react";
import { api, type Match, type RankedDay, type Strength } from "../api";
import { Alert } from "../components/Alert";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { IncompleteSetup } from "../components/IncompleteSetup";
import { Loaded } from "../components/Loaded";
import { PageTitle } from "../components/Page";
import { formatNumber, messages } from "../i18n";
import type { CandidateFilter } from "./candidates";
import { MatchCard } from "./MatchCard";
import { MatchForm } from "./MatchForm";
import { MatchPanel } from "./MatchPanel";
import { ScheduleExport } from "./ScheduleExport";
import { scheduleText } from "./scheduleText";
import { usePlan } from "./usePlan";

const text = messages.meeting;

type MeetingPageProps = { onSessionEnd: () => void };

/** Supports the coach while the coaches agree on the match dates. */
export function MeetingPage({ onSessionEnd }: MeetingPageProps) {
  return (
    <Loaded load={api.strength} onSessionEnd={onSessionEnd}>
      {(team) =>
        team.matchDays.length === 0 || team.players.length === 0 ? (
          <IncompleteSetup title={text.title} />
        ) : (
          <Meeting team={team} onSessionEnd={onSessionEnd} />
        )
      }
    </Loaded>
  );
}

type MatchFilter = "all" | "open" | "agreed";
const matchFilters: MatchFilter[] = ["all", "open", "agreed"];

const isOpenMatch = (match: Match) => match.date === null;

function Meeting({
  team,
  onSessionEnd,
}: MeetingPageProps & { team: Strength }) {
  const { plan, error, pending, change } = usePlan(team, onSessionEnd);
  const [filter, setFilter] = useState<MatchFilter>("all");
  const [adding, setAdding] = useState(false);
  const [candidateFilter, setCandidateFilter] = useState<CandidateFilter>({
    onlyBest: true,
    month: "all",
    weekdays: [],
  });
  // undefined: the coach has not chosen yet. null: closed by the coach.
  const [selectedId, setSelectedId] = useState<number | null>();

  const open = plan.matches.filter(isOpenMatch);
  const agreed = plan.matches.filter((match) => !isOpenMatch(match));
  const shown = { all: plan.matches, open, agreed }[filter];
  const selected =
    selectedId === null
      ? undefined
      : (shown.find(({ id }) => id === selectedId) ??
        shown.find(isOpenMatch) ??
        shown[0]);
  const dayOf = (match: Match) =>
    team.ranking.find(({ date }) => date === match.date);

  async function agree(match: Match, date: string) {
    const next = await change(api.setMatchDate(match.id, date));
    // Continue with the next match, as the coaches do at the meeting.
    if (next) setSelectedId(next.matches.find(isOpenMatch)?.id ?? match.id);
  }

  const panel = selected && (
    <MatchPanel
      key={selected.id}
      match={selected}
      team={team}
      plan={plan}
      pending={pending}
      change={change}
      onAgree={(date) => agree(selected, date)}
      filter={candidateFilter}
      onFilter={setCandidateFilter}
    />
  );

  return (
    <div className="flex flex-col gap-gutter-lg">
      <PageTitle title={text.title}>
        <p className="text-label-lg text-primary">
          {team.teamName} · {team.halfSeason?.name}
        </p>
        <p className="mt-gutter-sm">{text.text}</p>
      </PageTitle>
      <Progress
        open={open}
        agreedCount={agreed.length}
        days={agreed.flatMap((match) => dayOf(match) ?? [])}
      />
      {error && <Alert>{error}</Alert>}

      <div className="grid items-start gap-gutter-lg lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <section
          aria-label={text.matches}
          className="flex flex-col gap-gutter-md"
        >
          <fieldset className="flex flex-wrap gap-gutter-xs">
            <legend className="sr-only">{text.filter.label}</legend>
            {matchFilters.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
                className="min-h-11 rounded-full bg-surface-container-lowest px-gutter-md text-label-md transition-colors aria-pressed:bg-primary aria-pressed:text-on-primary"
              >
                {text.filter[value](
                  { all: plan.matches, open, agreed }[value].length,
                )}
              </button>
            ))}
          </fieldset>
          {shown.length === 0 && (
            <p className="text-body-lg text-on-surface-variant">
              {plan.matches.length === 0
                ? text.noMatches
                : text.noMatchInFilter}
            </p>
          )}
          <ul className="flex flex-col gap-gutter-sm">
            {shown.map((match) => (
              <MatchCard
                key={match.id}
                match={match}
                day={dayOf(match)}
                playerCount={team.players.length}
                isOpen={match === selected}
                onToggle={() =>
                  setSelectedId(match === selected ? null : match.id)
                }
              >
                {panel}
              </MatchCard>
            ))}
          </ul>
          {adding ? (
            <div className="rounded-lg bg-surface-container-lowest p-gutter-md shadow-card">
              <MatchForm
                title={text.newMatch}
                pending={pending}
                submitLabel={text.add}
                onSubmit={async (details) => {
                  const next = await change(api.addMatch(details));
                  if (!next) return;
                  setAdding(false);
                  setFilter("all");
                  setSelectedId(next.matches.at(-1)?.id);
                }}
                onCancel={() => setAdding(false)}
              />
            </div>
          ) : (
            <Button variant="secondary" onClick={() => setAdding(true)}>
              <Icon src={addIcon} />
              {text.add}
            </Button>
          )}
        </section>

        <div className="flex flex-col gap-gutter-lg lg:sticky lg:top-24">
          {/* Small screens show the panel inside the list instead. */}
          <aside className="hidden rounded-lg bg-surface-container-lowest p-gutter-lg shadow-card lg:block">
            {selected && (
              <h2 className="break-words font-headline text-title-lg">
                {selected.opponent}
              </h2>
            )}
            {panel ?? (
              <p className="text-body-lg text-on-surface-variant">
                {text.select}
              </p>
            )}
          </aside>
          <ScheduleExport
            schedule={scheduleText(
              `${team.teamName} · ${team.halfSeason?.name}`,
              team.teamName,
              plan.matches,
            )}
            disabled={agreed.length === 0}
          />
        </div>
      </div>
    </div>
  );
}

type ProgressProps = {
  open: Match[];
  agreedCount: number;
  /** The agreed match days. */
  days: RankedDay[];
};

function Progress({ open, agreedCount, days }: ProgressProps) {
  const total = open.length + agreedCount;
  const strengths = days.flatMap(({ strength }) => strength ?? []);
  const average =
    strengths.reduce((sum, strength) => sum + strength, 0) / strengths.length;
  const fullCount = days.filter(
    ({ strength, unavailable }) =>
      strength !== null && unavailable.length === 0,
  ).length;
  const next = open[0];

  const cards = [
    {
      title: text.agreed,
      value: text.agreedOf(agreedCount, total),
    },
    {
      title: text.averageStrength,
      value: strengths.length > 0 ? formatNumber(Math.round(average)) : "–",
      hint:
        agreedCount > 0
          ? text.fullLineups(fullCount, agreedCount)
          : text.nothingAgreed,
    },
    {
      title: text.open,
      value: formatNumber(open.length),
      hint: next ? text.next(next.opponent) : total > 0 && text.allAgreed,
    },
  ];

  return (
    <section
      aria-label={text.progress}
      aria-live="polite"
      className="grid grid-cols-3 gap-gutter-sm md:gap-gutter-md"
    >
      {cards.map(({ title, value, hint }) => (
        <div
          key={title}
          className="flex min-w-0 flex-col gap-gutter-xs rounded-lg bg-surface-container-lowest p-gutter-sm shadow-card md:p-gutter-lg"
        >
          <h2 className="text-label-md text-on-surface-variant">{title}</h2>
          <p className="font-headline text-headline-md tabular-nums">{value}</p>
          {title === text.agreed && (
            <div
              aria-hidden="true"
              className="h-2 overflow-hidden rounded-full bg-surface-container-high"
            >
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${total && (agreedCount / total) * 100}%` }}
              />
            </div>
          )}
          {hint && (
            <p className="break-words text-label-md font-normal text-on-surface-variant">
              {hint}
            </p>
          )}
        </div>
      ))}
    </section>
  );
}
