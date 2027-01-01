import { useCallback, useEffect, useState } from "react";
import { ApiError, api, type Setup } from "./api";
import { Alert } from "./components/Alert";
import { AppHeader } from "./components/AppHeader";
import { Button } from "./components/Button";
import { messages } from "./i18n";
import { LoginPage } from "./LoginPage";
import { SetupPage } from "./setup/SetupPage";

type State =
  { view: "loading" | "failed" | "login" } | { view: "setup"; setup: Setup };

async function load(): Promise<State> {
  try {
    const { email } = await api.session();
    if (email === null) return { view: "login" };
    return { view: "setup", setup: await api.setup() };
  } catch {
    return { view: "failed" };
  }
}

export function App() {
  const [state, setState] = useState<State>({ view: "loading" });
  const [logoutFailed, setLogoutFailed] = useState(false);

  const reload = useCallback(async () => setState(await load()), []);
  const showLogin = useCallback(() => setState({ view: "login" }), []);

  useEffect(() => {
    reload();
  }, [reload]);

  async function logout() {
    setLogoutFailed(false);
    try {
      await api.logout();
      showLogin();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) showLogin();
      else setLogoutFailed(true);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader>
        {state.view === "setup" && (
          <Button variant="secondary" onClick={logout}>
            {messages.logout}
          </Button>
        )}
      </AppHeader>
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter-md py-gutter-lg md:px-gutter-lg md:py-gutter-xl">
        {logoutFailed && state.view === "setup" && (
          <Alert>{messages.logoutFailed}</Alert>
        )}
        {state.view === "loading" && (
          <p role="status" className="text-body-lg text-on-surface-variant">
            {messages.loading}
          </p>
        )}
        {state.view === "failed" && (
          <div className="flex flex-col items-start gap-gutter-md">
            <Alert>{messages.loadFailed}</Alert>
            <Button onClick={reload}>{messages.retry}</Button>
          </div>
        )}
        {state.view === "login" && <LoginPage onLogin={reload} />}
        {state.view === "setup" && (
          <SetupPage initial={state.setup} onSessionEnd={showLogin} />
        )}
      </main>
    </div>
  );
}
