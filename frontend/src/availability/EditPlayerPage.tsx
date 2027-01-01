import backIcon from "@material-symbols/svg-400/outlined/arrow_back.svg";
import { useState } from "react";
import { type Answer, ApiError, api, type Overview } from "../api";
import { Alert } from "../components/Alert";
import { Icon } from "../components/Icon";
import { Link } from "../components/Link";
import { Loaded } from "../components/Loaded";
import { PageTitle } from "../components/Page";
import { messages } from "../i18n";
import { paths } from "../paths";
import { AvailabilityEditor } from "./AvailabilityEditor";

const text = messages.responses;

type EditPlayerPageProps = { playerId: number; onSessionEnd: () => void };

/** Lets the coach enter dates that a player reported in another way. */
export function EditPlayerPage({
  playerId,
  onSessionEnd,
}: EditPlayerPageProps) {
  return (
    <div className="flex flex-col gap-gutter-lg">
      <Link
        href={paths.responses}
        className="inline-flex min-h-11 items-center gap-gutter-sm self-start text-label-lg text-primary"
      >
        <Icon src={backIcon} />
        {text.back}
      </Link>
      <Loaded load={api.overview} onSessionEnd={onSessionEnd}>
        {(overview) => (
          <PlayerEditor
            initial={overview}
            playerId={playerId}
            onSessionEnd={onSessionEnd}
          />
        )}
      </Loaded>
    </div>
  );
}

function PlayerEditor({
  initial,
  playerId,
  onSessionEnd,
}: EditPlayerPageProps & { initial: Overview }) {
  const [overview, setOverview] = useState(initial);
  const player = overview.players.find(({ id }) => id === playerId);

  async function save(answer: Answer) {
    try {
      setOverview(await api.answerAsCoach(playerId, answer));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSessionEnd();
      throw error;
    }
  }

  if (!player) return <Alert>{text.unknownPlayer}</Alert>;
  if (overview.matchDays.length === 0)
    return <Alert>{messages.incomplete.text}</Alert>;
  return (
    <>
      <PageTitle title={text.editTitle(player.name)}>{text.editText}</PageTitle>
      <AvailabilityEditor
        matchDays={overview.matchDays}
        response={player.response}
        save={save}
      />
    </>
  );
}
