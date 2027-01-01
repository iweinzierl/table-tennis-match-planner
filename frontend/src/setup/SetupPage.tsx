import { useState } from "react";
import type { Setup } from "../api";
import { messages } from "../i18n";
import { HalfSeasonForm } from "./HalfSeasonForm";
import { PlayersForm } from "./PlayersForm";
import { TeamForm } from "./TeamForm";

type SetupPageProps = { initial: Setup; onSessionEnd: () => void };

/** Each section is saved on its own. Players and half-season need a team. */
export function SetupPage({ initial, onSessionEnd }: SetupPageProps) {
  const [setup, setSetup] = useState(initial);
  const shared = { onSaved: setSetup, onSessionEnd };

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div>
        <h1 className="text-balance font-headline text-display-lg-mobile md:text-display-lg">
          {messages.setup.title}
        </h1>
        <p className="max-w-prose text-pretty text-body-lg text-on-surface-variant">
          {messages.setup.text}
        </p>
      </div>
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
