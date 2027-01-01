import type { ComponentProps, ReactNode } from "react";
import { AppHeader } from "./AppHeader";

type PageProps = ComponentProps<typeof AppHeader> & { children: ReactNode };

export function Page({ children, ...header }: PageProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader {...header} />
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter-md py-gutter-lg md:px-gutter-lg md:py-gutter-xl">
        {children}
      </main>
    </div>
  );
}

type PageTitleProps = { title: string; children?: ReactNode };

export function PageTitle({ title, children }: PageTitleProps) {
  return (
    <div>
      <h1 className="text-balance font-headline text-display-lg-mobile md:text-display-lg">
        {title}
      </h1>
      <div className="max-w-prose text-pretty text-body-lg text-on-surface-variant">
        {children}
      </div>
    </div>
  );
}
