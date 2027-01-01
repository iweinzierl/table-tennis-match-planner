import errorIcon from "@material-symbols/svg-400/outlined/error.svg";
import type { ReactNode } from "react";
import { Icon } from "./Icon";

export function Alert({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="flex items-center gap-gutter-sm rounded-md bg-error-container px-gutter-md py-gutter-sm text-body-md text-on-error-container"
    >
      <Icon src={errorIcon} />
      {children}
    </p>
  );
}
