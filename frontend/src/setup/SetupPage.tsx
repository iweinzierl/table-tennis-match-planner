import { useState } from "react";
import { api, type Setup } from "../api";
import { Loaded } from "../components/Loaded";
import { PageTitle } from "../components/Page";
import { messages } from "../i18n";
import { HalfSeasonForm } from "./HalfSeasonForm";
import { PlayersForm } from "./PlayersForm";
import { TeamForm } from "./TeamForm";

type SetupPageProps = { onSessionEnd: () => void };

export function SetupPage({ onSessionEnd }: SetupPageProps) {
  return (
    <Loaded load={api.setup} onSessionEnd={onSessionEnd}>
      {(setup) => <SetupForms initial={setup} onSessionEnd={onSessionEnd} />}
    </Loaded>
  );
}

/** Each section is saved on its own. Players and half-season need a team. */
function SetupForms({
  initial,
  onSessionEnd,
}: SetupPageProps & { initial: Setup }) {
  const [setup, setSetup] = useState(initial);
  const shared = { onSaved: setSetup, onSessionEnd };

  return (
    <div className="flex flex-col gap-gutter-lg">
      <PageTitle title={messages.setup.title}>{messages.setup.text}</PageTitle>
      <TeamForm team={setup.team} {...shared} />
      {setup.team ? (
        <>
          <PlayersForm players={setup.players} {...shared} />
          <HalfSeasonForm
            halfSeason={setup.halfSeason}
            matchDayCount={setup.matchDays.length}
            {...shared}
          />
        </>
      ) : (
        <p className="text-body-lg text-on-surface-variant">
          {messages.setup.teamFirst}
        </p>
      )}
    </div>
  );
}
