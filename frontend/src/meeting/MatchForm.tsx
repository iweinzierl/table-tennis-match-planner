import { type SubmitEvent, useId, useState } from "react";
import type { MatchDetails } from "../api";
import { Button } from "../components/Button";
import { SelectField, TextField } from "../components/Field";
import { messages } from "../i18n";

const text = messages.meeting;

type MatchFormProps = {
  title: string;
  initial?: MatchDetails;
  pending: boolean;
  submitLabel: string;
  onSubmit: (match: MatchDetails) => void;
  onCancel: () => void;
};

const emptyMatch: MatchDetails = {
  opponent: "",
  isHome: true,
  time: "19:30",
  note: "",
};

export function MatchForm({
  title,
  initial = emptyMatch,
  pending,
  submitLabel,
  onSubmit,
  onCancel,
}: MatchFormProps) {
  const titleId = useId();
  const [draft, setDraft] = useState<MatchDetails>({
    opponent: initial.opponent,
    isHome: initial.isHome,
    time: initial.time,
    note: initial.note,
  });
  const change = (part: Partial<MatchDetails>) =>
    setDraft({ ...draft, ...part });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    onSubmit(draft);
  }

  return (
    <form aria-labelledby={titleId} onSubmit={submit}>
      <fieldset disabled={pending} className="flex flex-col gap-gutter-md">
        <h3 id={titleId} className="font-headline text-title-lg">
          {title}
        </h3>
        <TextField
          label={text.opponent}
          placeholder={text.opponentPlaceholder}
          required
          autoFocus
          value={draft.opponent}
          onChange={(event) => change({ opponent: event.target.value })}
        />
        <div className="grid grid-cols-2 gap-gutter-sm">
          <SelectField
            label={text.venue}
            value={draft.isHome ? "home" : "away"}
            onChange={(event) =>
              change({ isHome: event.target.value === "home" })
            }
          >
            <option value="home">{text.home}</option>
            <option value="away">{text.away}</option>
          </SelectField>
          <TextField
            label={text.time}
            type="time"
            required
            value={draft.time}
            onChange={(event) => change({ time: event.target.value })}
          />
        </div>
        <TextField
          label={text.note}
          placeholder={text.notePlaceholder}
          value={draft.note}
          onChange={(event) => change({ note: event.target.value })}
        />
        <div className="flex flex-wrap gap-gutter-sm">
          <Button type="submit">{submitLabel}</Button>
          <Button variant="secondary" onClick={onCancel}>
            {text.cancel}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
