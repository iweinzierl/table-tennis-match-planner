import { type SubmitEvent, useState } from "react";
import { ApiError, api } from "./api";
import { Alert } from "./components/Alert";
import { Button } from "./components/Button";
import { TextField } from "./components/Field";
import { messages } from "./i18n";

const text = messages.login;

function errorText(error: unknown): string {
  if (error instanceof ApiError && error.status === 401)
    return text.wrongCredentials;
  if (error instanceof ApiError && error.status === 429)
    return text.tooManyAttempts;
  return text.failed;
}

export function LoginPage({ onLogin }: { onLogin: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    setPending(true);
    setError(undefined);
    try {
      await api.login(email, password);
      onLogin();
    } catch (cause) {
      setError(errorText(cause));
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="mx-auto flex max-w-[420px] flex-col gap-gutter-md rounded-lg bg-surface-container-lowest p-gutter-lg shadow-card"
    >
      <h1 className="font-headline text-display-lg-mobile">{text.title}</h1>
      <p className="text-body-lg text-on-surface-variant">{text.text}</p>
      <TextField
        label={text.email}
        type="email"
        autoComplete="username"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <TextField
        label={text.password}
        type="password"
        autoComplete="current-password"
        maxLength={undefined}
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      {error && <Alert>{error}</Alert>}
      <Button type="submit" disabled={pending}>
        {text.submit}
      </Button>
    </form>
  );
}
