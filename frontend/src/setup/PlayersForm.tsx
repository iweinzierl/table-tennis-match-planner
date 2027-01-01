import addIcon from "@material-symbols/svg-400/outlined/add.svg";
import downIcon from "@material-symbols/svg-400/outlined/arrow_downward.svg";
import upIcon from "@material-symbols/svg-400/outlined/arrow_upward.svg";
import removeIcon from "@material-symbols/svg-400/outlined/delete.svg";
import { useState } from "react";
import { api, type Player } from "../api";
import { Button, IconButton } from "../components/Button";
import { TextField } from "../components/Field";
import { Icon } from "../components/Icon";
import { messages } from "../i18n";
import { changeRow, moveRow, type Row, toRow } from "./rows";
import { SectionForm, type SectionProps } from "./SectionForm";

const text = messages.players;
const maxPlayers = 30;

/** The TTR stays text while it is edited, so that the field can be empty. */
type Draft = { id: number; name: string; ttr: string };

const toDraft = (player: Player): Row<Draft> =>
  toRow({ ...player, ttr: String(player.ttr) });

export function PlayersForm({
  players,
  onSaved,
  onSessionEnd,
}: SectionProps & { players: Player[] }) {
  const [rows, setRows] = useState(() => players.map(toDraft));

  async function save() {
    const setup = await api.savePlayers(
      rows.map(({ id, name, ttr }) => ({ id, name, ttr: Number(ttr) })),
    );
    // New players have an ID now. Without it, the next save would replace them.
    setRows(
      rows.map((row, index) => ({
        ...row,
        id: setup.players[index]?.id ?? row.id,
      })),
    );
    return setup;
  }

  return (
    <SectionForm
      title={text.title}
      value={JSON.stringify(rows.map((row) => [row.key, row.name, row.ttr]))}
      save={save}
      onSaved={onSaved}
      onSessionEnd={onSessionEnd}
    >
      <p className="text-body-md text-on-surface-variant">
        {rows.length > 0 ? text.text : text.empty}
      </p>
      <ol className="flex flex-col gap-gutter-md">
        {rows.map((row, index) => {
          const label = row.name.trim() || text.player(index + 1);
          return (
            <li
              key={row.key}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-gutter-sm border-b border-outline-variant/40 pb-gutter-md md:grid-cols-[2rem_minmax(0,1fr)_7rem_auto]"
            >
              <span className="self-center text-title-md text-on-surface-variant md:self-end md:pb-gutter-sm">
                {index + 1}.
              </span>
              <div className="flex md:order-last">
                <IconButton
                  icon={upIcon}
                  label={text.moveUp(label)}
                  disabled={index === 0}
                  onClick={() => setRows(moveRow(rows, index, -1))}
                />
                <IconButton
                  icon={downIcon}
                  label={text.moveDown(label)}
                  disabled={index === rows.length - 1}
                  onClick={() => setRows(moveRow(rows, index, 1))}
                />
                <IconButton
                  icon={removeIcon}
                  label={text.remove(label)}
                  onClick={() =>
                    setRows(rows.filter((other) => other.key !== row.key))
                  }
                />
              </div>
              <TextField
                label={text.name}
                required
                value={row.name}
                onChange={(event) =>
                  setRows(
                    changeRow(rows, row.key, { name: event.target.value }),
                  )
                }
              />
              <div className="w-28 md:w-auto">
                <TextField
                  label={text.ttr}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={3500}
                  required
                  value={row.ttr}
                  onChange={(event) =>
                    setRows(
                      changeRow(rows, row.key, { ttr: event.target.value }),
                    )
                  }
                />
              </div>
            </li>
          );
        })}
      </ol>
      {rows.length < maxPlayers && (
        <Button
          variant="secondary"
          className="self-start"
          onClick={() =>
            setRows([...rows, toRow({ id: 0, name: "", ttr: "" })])
          }
        >
          <Icon src={addIcon} />
          {text.add}
        </Button>
      )}
    </SectionForm>
  );
}
