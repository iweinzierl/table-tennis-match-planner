import { useState } from "react";
import { api, type Team } from "../api";
import { SelectField, TextField } from "../components/Field";
import { messages } from "../i18n";
import { SectionForm, type SectionProps } from "./SectionForm";

const text = messages.team;
const lineupSizes = [1, 2, 3, 4, 5, 6];

export function TeamForm({
  team,
  ...shared
}: SectionProps & { team: Team | null }) {
  const [draft, setDraft] = useState<Team>(
    team ?? { name: "", league: "", lineupSize: 4 },
  );
  const change = (part: Partial<Team>) => setDraft({ ...draft, ...part });

  return (
    <SectionForm
      title={text.title}
      value={draft}
      save={() => api.saveTeam(draft)}
      {...shared}
    >
      <div className="grid gap-gutter-md md:grid-cols-2">
        <TextField
          label={text.name}
          required
          value={draft.name}
          onChange={(event) => change({ name: event.target.value })}
        />
        <TextField
          label={text.league}
          value={draft.league}
          onChange={(event) => change({ league: event.target.value })}
        />
        <SelectField
          label={text.lineupSize}
          hint={text.lineupHint}
          value={draft.lineupSize}
          onChange={(event) =>
            change({ lineupSize: Number(event.target.value) })
          }
        >
          {lineupSizes.map((size) => (
            <option key={size}>{size}</option>
          ))}
        </SelectField>
      </div>
    </SectionForm>
  );
}
