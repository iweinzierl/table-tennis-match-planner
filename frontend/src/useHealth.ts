import { useEffect, useState } from "react";

export type Health = "loading" | "ok" | "error";

/** Asks the server once whether it and its database are reachable. */
export function useHealth(): Health {
  const [health, setHealth] = useState<Health>("loading");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/health", { signal: controller.signal })
      .then((response) => setHealth(response.ok ? "ok" : "error"))
      .catch(() => {
        if (!controller.signal.aborted) setHealth("error");
      });
    return () => controller.abort();
  }, []);

  return health;
}
