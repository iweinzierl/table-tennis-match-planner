import logo from "@material-symbols/svg-400/outlined/sports_tennis.svg";
import { messages } from "../i18n";
import { Icon } from "./Icon";

export function AppHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-outline-variant/40 bg-surface-container-lowest">
      <div className="mx-auto flex max-w-[1120px] items-center gap-gutter-md px-gutter-md py-gutter-sm md:px-gutter-lg md:py-gutter-md">
        <div className="flex size-10 items-center justify-center rounded-full bg-primary text-on-primary shadow-sm">
          <Icon src={logo} />
        </div>
        <div>
          <p className="font-headline text-title-lg">{messages.appName}</p>
          <p className="text-body-md text-on-surface-variant">
            {messages.tagline}
          </p>
        </div>
      </div>
    </header>
  );
}
