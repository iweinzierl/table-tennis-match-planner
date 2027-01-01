import { messages } from "../i18n";
import { paths } from "../paths";
import { buttonStyle } from "./Button";
import { Link } from "./Link";
import { PageTitle } from "./Page";

const text = messages.incomplete;

/** Shown in place of a page that needs players and match days. */
export function IncompleteSetup({ title }: { title: string }) {
  return (
    <div className="flex flex-col items-start gap-gutter-lg">
      <PageTitle title={title}>{text.text}</PageTitle>
      <Link href={paths.setup} className={buttonStyle("primary")}>
        {text.goToSetup}
      </Link>
    </div>
  );
}
