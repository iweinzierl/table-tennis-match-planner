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
import { MeetingPage } from "./meeting/MeetingPage";
import { paths } from "./paths";
import { SetupPage } from "./setup/SetupPage";
import { StrengthPage } from "./strength/StrengthPage";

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
  if (path === paths.strength)
    return <StrengthPage onSessionEnd={onSessionEnd} />;
  if (path === paths.meeting)
    return <MeetingPage onSessionEnd={onSessionEnd} />;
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
    { href: paths.strength, label: messages.nav.strength },
    { href: paths.meeting, label: messages.nav.meeting },
    { href: paths.setup, label: messages.nav.setup },
  ];
  const current = entries.some(({ href }) => href === path)
    ? path
    : paths.responses;
  return (
    <nav
      aria-label={messages.nav.label}
      className="flex gap-gutter-xs rounded-full bg-surface-container p-gutter-xs max-[359px]:gap-0"
    >
      {entries.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={href === current ? "page" : undefined}
          className="flex min-h-9 flex-auto items-center justify-center rounded-full px-gutter-sm text-label-md text-on-surface-variant max-[389px]:px-gutter-xs max-[359px]:tracking-tight sm:px-gutter-md sm:text-label-lg transition-colors aria-[current=page]:bg-surface-container-lowest aria-[current=page]:text-primary aria-[current=page]:shadow-sm"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
