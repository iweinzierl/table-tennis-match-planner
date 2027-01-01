import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "./api";
import { EditPlayerPage } from "./availability/EditPlayerPage";
import { ResponsesPage } from "./availability/ResponsesPage";
import { Alert } from "./components/Alert";
import { Button } from "./components/Button";
import { Link } from "./components/Link";
import { Page } from "./components/Page";
import { messages } from "./i18n";
import { LoginPage } from "./LoginPage";
import { paths } from "./paths";
import { SetupPage } from "./setup/SetupPage";

type Session = "loading" | "failed" | "loggedOut" | "loggedIn";

export function CoachApp({ path }: { path: string }) {
  const [session, setSession] = useState<Session>("loading");
  const [logoutFailed, setLogoutFailed] = useState(false);

  const checkSession = useCallback(async () => {
    try {
      const { email } = await api.session();
      setSession(email === null ? "loggedOut" : "loggedIn");
    } catch {
      setSession("failed");
    }
  }, []);
  const endSession = useCallback(() => setSession("loggedOut"), []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  async function logout() {
    setLogoutFailed(false);
    try {
      await api.logout();
      endSession();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) endSession();
      else setLogoutFailed(true);
    }
  }

  if (session !== "loggedIn") {
    return (
      <Page>
        {session === "loading" && (
          <p role="status" className="text-body-lg text-on-surface-variant">
            {messages.loading}
          </p>
        )}
        {session === "failed" && (
          <div className="flex flex-col items-start gap-gutter-md">
            <Alert>{messages.loadFailed}</Alert>
            <Button onClick={checkSession}>{messages.retry}</Button>
          </div>
        )}
        {session === "loggedOut" && <LoginPage onLogin={checkSession} />}
      </Page>
    );
  }

  return (
    <Page
      navigation={<Navigation path={path} />}
      actions={
        <Button variant="secondary" onClick={logout}>
          {messages.logout}
        </Button>
      }
    >
      {logoutFailed && <Alert>{messages.logoutFailed}</Alert>}
      <CoachPage path={path} onSessionEnd={endSession} />
    </Page>
  );
}

type CoachPageProps = { path: string; onSessionEnd: () => void };

function CoachPage({ path, onSessionEnd }: CoachPageProps) {
  if (path === paths.setup) return <SetupPage onSessionEnd={onSessionEnd} />;
  const playerId = paths.playerIdOf(path);
  if (playerId !== undefined)
    return (
      <EditPlayerPage
        key={playerId}
        playerId={playerId}
        onSessionEnd={onSessionEnd}
      />
    );
  return <ResponsesPage onSessionEnd={onSessionEnd} />;
}

function Navigation({ path }: { path: string }) {
  const entries = [
    { href: paths.responses, label: messages.nav.responses },
    { href: paths.setup, label: messages.nav.setup },
  ];
  const current = path === paths.setup ? paths.setup : paths.responses;
  return (
    <nav
      aria-label={messages.nav.label}
      className="grid grid-cols-2 gap-gutter-xs rounded-full bg-surface-container p-gutter-xs"
    >
      {entries.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={href === current ? "page" : undefined}
          className="flex min-h-9 items-center justify-center rounded-full px-gutter-md text-label-lg text-on-surface-variant transition-colors aria-[current=page]:bg-surface-container-lowest aria-[current=page]:text-primary aria-[current=page]:shadow-sm"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
