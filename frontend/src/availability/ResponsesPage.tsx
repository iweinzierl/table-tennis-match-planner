import { useId, useState } from "react";
import {
  ApiError,
  api,
  type Overview,
  type PlayerResponse,
  type PlayerStatus,
} from "../api";
import { Alert } from "../components/Alert";
import { Button, buttonStyle } from "../components/Button";
import { TextField } from "../components/Field";
import { Link } from "../components/Link";
import { Loaded } from "../components/Loaded";
import { PageTitle } from "../components/Page";
import { formatMoment } from "../dates";
import { messages } from "../i18n";
import { paths } from "../paths";
import { playerLink } from "./playerLink";

const text = messages.responses;

type ResponsesPageProps = { onSessionEnd: () => void };

/** Shows the coach who has answered and hands out the personal links. */
export function ResponsesPage({ onSessionEnd }: ResponsesPageProps) {
  return (
    <Loaded load={api.overview} onSessionEnd={onSessionEnd}>
      {(overview) => (
        <Responses overview={overview} onSessionEnd={onSessionEnd} />
      )}
    </Loaded>
  );
}

type Status = keyof typeof text.status;

function statusOf(response: PlayerResponse | null): Status {
  if (!response) return "missing";
  return response.outdated ? "outdated" : "answered";
}

function Responses({
  overview,
  onSessionEnd,
}: ResponsesPageProps & { overview: Overview }) {
  const { halfSeason, matchDays, players, teamName } = overview;

  if (matchDays.length === 0 || players.length === 0) {
    return (
      <div className="flex flex-col items-start gap-gutter-lg">
        <PageTitle title={text.title}>{text.incomplete}</PageTitle>
        <Link href={paths.setup} className={buttonStyle("primary")}>
          {text.goToSetup}
        </Link>
      </div>
    );
  }

  const answered = players.filter(
    ({ response }) => statusOf(response) === "answered",
  );
  return (
    <div className="flex flex-col gap-gutter-lg">
      <PageTitle title={text.title}>
        <p className="text-label-lg text-primary">
          {teamName} · {halfSeason?.name}
        </p>
        <p className="mt-gutter-sm">
          {text.answered(answered.length, players.length)}
        </p>
      </PageTitle>
      <ul className="flex flex-col gap-gutter-md">
        {players.map((player) => (
          <PlayerCard
            key={player.id}
            player={player}
            matchDayCount={matchDays.length}
            onSessionEnd={onSessionEnd}
          />
        ))}
      </ul>
    </div>
  );
}

const statusStyles: Record<Status, string> = {
  missing: "bg-surface-container text-on-surface-variant",
  outdated: "bg-error-container text-on-error-container",
  answered: "bg-surface-variant text-primary",
};

type PlayerCardProps = ResponsesPageProps & {
  player: PlayerStatus;
  matchDayCount: number;
};

function PlayerCard({ player, matchDayCount, onSessionEnd }: PlayerCardProps) {
  const nameId = useId();
  const { response } = player;
  const status = statusOf(response);

  return (
    <li
      aria-labelledby={nameId}
      className="flex flex-col gap-gutter-md rounded-lg bg-surface-container-lowest p-gutter-md shadow-card md:p-gutter-lg"
    >
      <div>
        <div className="flex items-center justify-between gap-gutter-md">
          <h2
            id={nameId}
            className="min-w-0 break-words font-headline text-title-lg"
          >
            {player.name}
          </h2>
          <span
            className={`shrink-0 rounded-full px-gutter-md py-gutter-xs text-label-md ${statusStyles[status]}`}
          >
            {text.status[status]}
          </span>
        </div>
        {response && (
          <p className="text-body-md text-on-surface-variant">
            {text.unavailable(response.unavailable.length, matchDayCount)},{" "}
            {text.enteredBy[response.enteredBy](
              formatMoment(response.respondedAt),
            )}
          </p>
        )}
        {status === "outdated" && (
          <p className="text-body-md text-on-surface-variant">
            {text.outdatedHint}
          </p>
        )}
        {response?.note && (
          <p className="mt-gutter-sm break-words text-body-lg">
            „{response.note}“
          </p>
        )}
      </div>
      <PlayerActions player={player} onSessionEnd={onSessionEnd} />
    </li>
  );
}

type PlayerActionsProps = ResponsesPageProps & { player: PlayerStatus };

function PlayerActions({ player, onSessionEnd }: PlayerActionsProps) {
  const [hasLink, setHasLink] = useState(player.hasLink);
  const [link, setLink] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function create() {
    setPending(true);
    setFailed(false);
    setConfirming(false);
    try {
      const { token } = await api.createLink(player.id);
      setLink(playerLink(token));
      setHasLink(true);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSessionEnd();
      else setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {link && <NewLink key={link} name={player.name} link={link} />}
      {failed && <Alert>{text.linkFailed}</Alert>}
      {confirming ? (
        <div className="flex flex-col gap-gutter-sm">
          <p className="text-body-md">{text.renewWarning}</p>
          <div className="flex flex-wrap gap-gutter-sm">
            <Button onClick={create}>{text.renewLink}</Button>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              {text.cancel}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-gutter-sm">
          <Link
            href={paths.player(player.id)}
            className={buttonStyle("secondary")}
          >
            {text.edit}
          </Link>
          <Button
            variant="secondary"
            disabled={pending}
            onClick={hasLink ? () => setConfirming(true) : create}
          >
            {hasLink ? text.renewLink : text.createLink}
          </Button>
        </div>
      )}
    </>
  );
}

function NewLink({ name, link }: { name: string; link: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    // Without permission, the coach can still copy from the selected field.
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-col gap-gutter-xs rounded-md bg-surface-container-low p-gutter-md">
      <div className="grid items-end gap-gutter-sm sm:grid-cols-[minmax(0,1fr)_auto]">
        <TextField
          label={text.linkLabel(name)}
          readOnly
          value={link}
          onFocus={(event) => event.target.select()}
        />
        <Button onClick={copy}>{copied ? text.copied : text.copy}</Button>
      </div>
      <p className="text-body-md text-on-surface-variant">{text.linkHint}</p>
    </div>
  );
}
