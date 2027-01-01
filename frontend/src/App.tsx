import okIcon from "@material-symbols/svg-400/outlined/check_circle.svg";
import errorIcon from "@material-symbols/svg-400/outlined/error.svg";
import loadingIcon from "@material-symbols/svg-400/outlined/hourglass_empty.svg";
import { AppHeader } from "./components/AppHeader";
import { Icon } from "./components/Icon";
import { messages } from "./i18n";
import { type Health, useHealth } from "./useHealth";

const statusStyles: Record<Health, { icon: string; className: string }> = {
  loading: {
    icon: loadingIcon,
    className: "bg-surface-container text-on-surface-variant",
  },
  ok: { icon: okIcon, className: "bg-surface-variant text-primary" },
  error: {
    icon: errorIcon,
    className: "bg-error-container text-on-error-container",
  },
};

export function App() {
  const health = useHealth();
  const status = statusStyles[health];

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter-md py-gutter-xl md:px-gutter-lg">
        <section className="flex flex-col items-start gap-gutter-md rounded-lg bg-surface-container-lowest p-gutter-lg shadow-card">
          <h1 className="text-balance font-headline text-display-lg-mobile md:text-display-lg">
            {messages.welcomeTitle}
          </h1>
          <p className="max-w-prose text-pretty text-body-lg text-on-surface-variant">
            {messages.welcomeText}
          </p>
          <p
            role="status"
            className={`inline-flex items-center gap-gutter-sm rounded-full px-gutter-md py-gutter-sm text-label-lg ${status.className}`}
          >
            <Icon src={status.icon} />
            {messages.status[health]}
          </p>
        </section>
      </main>
    </div>
  );
}
