import { type ReactNode, useCallback, useEffect, useState } from "react";
import { ApiError } from "../api";
import { messages } from "../i18n";
import { Alert } from "./Alert";
import { Button } from "./Button";

type LoadedProps<T> = {
  /** Must be the same function on every render, or it is called again. */
  load: () => Promise<T>;
  onSessionEnd?: () => void;
  /** Shown instead of the offer to retry when the data does not exist. */
  notFound?: string;
  children: (data: T) => ReactNode;
};

type State<T> =
  { status: "loading" | "failed" | "notFound" } | { status: "ready"; data: T };

/** Loads data and shows the waiting and error states around it. */
export function Loaded<T>({
  load,
  onSessionEnd,
  notFound,
  children,
}: LoadedProps<T>) {
  const [state, setState] = useState<State<T>>({ status: "loading" });

  const reload = useCallback(
    async (isCurrent: () => boolean = () => true) => {
      try {
        const data = await load();
        if (isCurrent()) setState({ status: "ready", data });
      } catch (error) {
        if (!isCurrent()) return;
        const code = error instanceof ApiError ? error.status : 0;
        if (code === 401 && onSessionEnd) onSessionEnd();
        else setState({ status: code === 404 ? "notFound" : "failed" });
      }
    },
    [load, onSessionEnd],
  );

  useEffect(() => {
    let current = true;
    reload(() => current);
    return () => {
      current = false;
    };
  }, [reload]);

  if (state.status === "ready") return children(state.data);
  if (state.status === "loading") {
    return (
      <p role="status" className="text-body-lg text-on-surface-variant">
        {messages.loading}
      </p>
    );
  }
  if (state.status === "notFound" && notFound) return <Alert>{notFound}</Alert>;
  return (
    <div className="flex flex-col items-start gap-gutter-md">
      <Alert>{messages.loadFailed}</Alert>
      <Button onClick={() => reload()}>{messages.retry}</Button>
    </div>
  );
}
