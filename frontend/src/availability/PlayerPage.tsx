import { useCallback, useState } from "react";
import { api, type Sheet } from "../api";
import { Loaded } from "../components/Loaded";
import { Page, PageTitle } from "../components/Page";
import { messages } from "../i18n";
import { AvailabilityEditor } from "./AvailabilityEditor";

const text = messages.sheet;

/** What a player sees after opening the personal link. */
export function PlayerPage({ token }: { token: string }) {
  const load = useCallback(() => api.sheet(token), [token]);
  return (
    <Page>
      <Loaded load={load} notFound={text.unknownLink}>
        {(sheet) => <PlayerSheet token={token} initial={sheet} />}
      </Loaded>
    </Page>
  );
}

function PlayerSheet({ token, initial }: { token: string; initial: Sheet }) {
  const [sheet, setSheet] = useState(initial);
  const { halfSeason, matchDays, playerName, response, teamName } = sheet;

  return (
    <div className="flex flex-col gap-gutter-lg">
      <PageTitle title={text.greeting(playerName)}>
        <p className="text-label-lg text-primary">
          {[teamName, halfSeason?.name].filter(Boolean).join(" · ")}
        </p>
        <p className="mt-gutter-sm">
          {matchDays.length > 0 ? text.text : text.noMatchDays}
        </p>
        {matchDays.length > 0 && !response && (
          <p className="mt-gutter-sm">{text.alwaysSave}</p>
        )}
      </PageTitle>
      {matchDays.length > 0 && (
        <AvailabilityEditor
          matchDays={matchDays}
          response={response}
          save={async (answer) =>
            setSheet(await api.answerAsPlayer(token, answer))
          }
        />
      )}
    </div>
  );
}
