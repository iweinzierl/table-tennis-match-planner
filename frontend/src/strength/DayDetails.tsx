import unavailableIcon from "@material-symbols/svg-400/outlined/cancel.svg";
import playsIcon from "@material-symbols/svg-400/outlined/check_circle.svg";
import substituteIcon from "@material-symbols/svg-400/outlined/swap_horiz.svg";
import type { PlayerStatus, RankedDay } from "../api";
import { Icon } from "../components/Icon";
import { formatLong, weekNumber } from "../dates";
import { formatNumber, messages } from "../i18n";
import { categoryOf, categoryStyles } from "./categories";

const text = messages.strength;

type DayDetailsProps = {
  day: RankedDay;
  players: PlayerStatus[];
  showTitle?: boolean;
};

/** Who plays, who could step in and who is missing on a match day. */
export function DayDetails({ day, players, showTitle }: DayDetailsProps) {
  const category = categoryOf(day);
  return (
    <div className="flex flex-col gap-gutter-md">
      {showTitle && (
        <>
          <div>
            <p className="text-label-md text-on-surface-variant">
              {messages.editor.week(weekNumber(day.date))}
            </p>
            <h2 className="font-headline text-title-lg">
              {formatLong(day.date)}
            </h2>
            <p
              className={`mt-gutter-sm inline-block rounded-full px-gutter-sm py-gutter-xs text-label-md ${categoryStyles[category]}`}
            >
              {text.category[category]}
            </p>
          </div>
          <dl className="flex justify-between gap-gutter-sm rounded-md bg-surface-container-low p-gutter-md">
            <div>
              <dt className="text-label-md text-on-surface-variant">
                {text.strength}
              </dt>
              <dd className="font-mono text-title-lg tabular-nums">
                {day.strength === null ? "–" : formatNumber(day.strength)}
              </dd>
            </div>
            <div className="text-right">
              <dt className="text-label-md text-on-surface-variant">
                {text.availableLabel}
              </dt>
              <dd className="font-mono text-title-lg tabular-nums">
                {players.length - day.unavailable.length}/{players.length}
              </dd>
            </div>
          </dl>
        </>
      )}
      <ul aria-label={text.lineup} className="flex flex-col gap-gutter-xs">
        {players.map((player, index) => (
          <PlayerRow
            key={player.id}
            day={day}
            player={player}
            position={index + 1}
          />
        ))}
      </ul>
    </div>
  );
}

type Role = keyof typeof text.role;

const roleStyles: Record<Role, { icon: string; row: string; mark: string }> = {
  plays: {
    icon: playsIcon,
    row: "bg-surface-variant",
    mark: "text-primary",
  },
  available: {
    icon: playsIcon,
    row: "bg-surface-container-low",
    mark: "text-on-surface-variant",
  },
  substitute: {
    icon: substituteIcon,
    row: "bg-surface-container-low",
    mark: "text-on-surface-variant",
  },
  unavailable: {
    icon: unavailableIcon,
    row: "bg-error-container/35",
    mark: "text-secondary",
  },
};

type PlayerRowProps = {
  day: RankedDay;
  player: PlayerStatus;
  position: number;
};

function PlayerRow({ day, player, position }: PlayerRowProps) {
  let role: Role = "substitute";
  if (day.unavailable.includes(player.id)) role = "unavailable";
  else if (day.strength === null) role = "available";
  else if (day.lineup.includes(player.id)) role = "plays";
  const style = roleStyles[role];
  const isUnconfirmed = day.unconfirmed.includes(player.id);

  return (
    <li
      className={`flex items-center gap-gutter-sm rounded-md px-gutter-sm py-gutter-xs ${style.row}`}
    >
      <Icon src={style.icon} className={`size-4 ${style.mark}`} />
      <div className="min-w-0 flex-1">
        <p
          className={`break-words text-body-md ${role === "unavailable" ? "text-on-surface-variant line-through" : ""}`}
        >
          {position}. {player.name}
        </p>
        <p className={`text-label-md font-normal ${style.mark}`}>
          {text.role[role]}
          {isUnconfirmed && (
            <span className="text-secondary"> · {text.unconfirmed}</span>
          )}
        </p>
      </div>
      <span className="font-mono text-mono-md text-on-surface-variant tabular-nums">
        {formatNumber(player.ttr)}
      </span>
    </li>
  );
}
