import type { ComponentProps, MouseEvent } from "react";
import { navigate } from "../navigation";

type LinkProps = ComponentProps<"a"> & { href: string };

/** Opens a page of the app without reloading it. */
export function Link({ href, ...props }: LinkProps) {
  function open(event: MouseEvent) {
    // Leave "open in a new tab" and similar to the browser.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    navigate(href);
  }
  return <a href={href} onClick={open} {...props} />;
}
