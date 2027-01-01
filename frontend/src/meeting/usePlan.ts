import { useState } from "react";
import { ApiError, type Plan } from "../api";
import { messages } from "../i18n";

const text = messages.plan;

/** Keeps the matches and the shortlist up to date while the coach changes
 * them. */
export function usePlan(initial: Plan, onSessionEnd: () => void) {
  const [plan, setPlan] = useState<Plan>(initial);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  /** Resolves to the new plan, or to undefined when the change failed. */
  async function change(request: Promise<Plan>): Promise<Plan | undefined> {
    setPending(true);
    setError(undefined);
    try {
      const next = await request;
      setPlan(next);
      return next;
    } catch (cause) {
      const status = cause instanceof ApiError ? cause.status : 0;
      if (status === 401) onSessionEnd();
      else if (status === 404) setError(text.gone);
      else if (status === 409) setError(text.dateTaken);
      else if (status === 422) setError(messages.form.invalid);
      else setError(text.failed);
    } finally {
      setPending(false);
    }
  }

  return { plan, error, pending, change };
}

export type Change = ReturnType<typeof usePlan>["change"];
