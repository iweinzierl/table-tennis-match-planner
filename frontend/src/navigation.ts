import { useSyncExternalStore } from "react";

function subscribe(listener: () => void) {
  window.addEventListener("popstate", listener);
  window.addEventListener("hashchange", listener);
  return () => {
    window.removeEventListener("popstate", listener);
    window.removeEventListener("hashchange", listener);
  };
}

/** The path of the current page, updated when the user navigates. */
export const usePath = () =>
  useSyncExternalStore(subscribe, () => window.location.pathname);

/** The part of the URL after "#". */
export const useFragment = () =>
  useSyncExternalStore(subscribe, () => window.location.hash.slice(1));

export function navigate(path: string) {
  window.history.pushState(null, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
}
