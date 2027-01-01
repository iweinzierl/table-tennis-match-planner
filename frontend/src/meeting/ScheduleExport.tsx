import copyIcon from "@material-symbols/svg-400/outlined/content_copy.svg";
import { useState } from "react";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { messages } from "../i18n";

const text = messages.meeting;

type ScheduleExportProps = { schedule: string; disabled: boolean };

/** Copies the agreed dates as text. */
export function ScheduleExport({ schedule, disabled }: ScheduleExportProps) {
  // Remembers what was copied, so that the note disappears after a change.
  const [copied, setCopied] = useState<string>();
  const [failed, setFailed] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(schedule);
      setCopied(schedule);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  return (
    <section
      aria-labelledby="schedule-export"
      className="flex flex-col gap-gutter-md rounded-lg bg-surface-container-lowest p-gutter-md shadow-card md:p-gutter-lg"
    >
      <div>
        <h2 id="schedule-export" className="font-headline text-title-md">
          {text.export}
        </h2>
        <p className="text-body-md text-on-surface-variant">
          {text.exportText}
        </p>
      </div>
      <Button disabled={disabled} onClick={copy}>
        <Icon src={copyIcon} />
        {copied === schedule ? text.copied : text.copy}
      </Button>
      {failed && (
        <>
          <p role="alert" className="text-body-md text-error">
            {text.copyFailed}
          </p>
          <textarea
            aria-label={text.schedule}
            readOnly
            rows={6}
            value={schedule}
            onFocus={(event) => event.target.select()}
            className="w-full rounded-md border border-outline-variant p-gutter-sm text-body-md"
          />
        </>
      )}
    </section>
  );
}
