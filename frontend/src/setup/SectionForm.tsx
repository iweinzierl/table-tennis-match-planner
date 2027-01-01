import okIcon from "@material-symbols/svg-400/outlined/check_circle.svg";
import { type ReactNode, type SubmitEvent, useId, useState } from "react";
import { ApiError, type Setup } from "../api";
import { Alert } from "../components/Alert";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { messages } from "../i18n";

const text = messages.form;

export type SectionProps = {
  onSaved: (setup: Setup) => void;
  onSessionEnd: () => void;
};

type SectionFormProps = SectionProps & {
  title: string;
  /** Identifies the current input. Once it differs from what was saved, the
   * note that it was saved disappears. */
  value: unknown;
  /** Returns what is wrong with the input, beyond the browser's own checks. */
  validate?: () => string | undefined;
  save: () => Promise<Setup>;
  children: ReactNode;
};

/** A card that saves one part of the setup and reports the outcome. */
export function SectionForm({
  title,
  value,
  validate,
  save,
  onSaved,
  onSessionEnd,
  children,
}: SectionFormProps) {
  const titleId = useId();
  const [pending, setPending] = useState(false);
  const [savedValue, setSavedValue] = useState<unknown>();
  const [error, setError] = useState<string>();

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    const problem = validate?.();
    setError(problem);
    if (problem) return;
    setPending(true);
    try {
      onSaved(await save());
      setSavedValue(value);
    } catch (cause) {
      const status = cause instanceof ApiError ? cause.status : 0;
      if (status === 401) onSessionEnd();
      else setError(status === 422 ? text.invalid : text.failed);
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      aria-labelledby={titleId}
      onSubmit={submit}
      className="rounded-lg bg-surface-container-lowest p-gutter-md shadow-card md:p-gutter-lg"
    >
      {/* Input during a save would be lost when the stored data comes back. */}
      <fieldset disabled={pending} className="flex flex-col gap-gutter-md">
        <h2 id={titleId} className="font-headline text-headline-md">
          {title}
        </h2>
        {children}
        {error && <Alert>{error}</Alert>}
        <div className="flex items-center gap-gutter-md">
          <Button type="submit">{pending ? text.saving : text.save}</Button>
          <p role="status" className="text-label-lg text-primary">
            {!error && !pending && savedValue === value && (
              <span className="inline-flex items-center gap-gutter-xs">
                <Icon src={okIcon} />
                {text.saved}
              </span>
            )}
          </p>
        </div>
      </fieldset>
    </form>
  );
}
