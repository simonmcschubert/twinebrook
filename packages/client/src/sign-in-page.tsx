import type { ReactNode } from "react";

/**
 * The frame of the pages before and around the app: what the app is for on the
 * left (on wide screens), the sign-in on the right. The layout of
 * `@meldgrove/ui/sign-in-page`, which always says that an app is part of
 * Meldgrove; Twinebrook is a brand of its own (docs/brand.md).
 */
export function SignInPage(props: {
  appName: string;
  /** What the app is for, in one sentence. */
  tagline: string;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="grid min-h-svh lg:grid-cols-2">
      <section className="bg-muted/60 hidden flex-col gap-10 p-10 lg:flex">
        <p className="font-semibold">{props.appName}</p>
        <p className="my-auto max-w-md text-3xl font-semibold tracking-tight">{props.tagline}</p>
      </section>
      <section className="flex flex-col items-center justify-center p-6">
        <div className="flex w-full max-w-sm flex-col gap-6">
          <div className="space-y-3 lg:hidden">
            <p className="font-semibold">{props.appName}</p>
            <p className="text-muted-foreground text-sm">{props.tagline}</p>
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">{props.title}</h1>
            {props.description ? <p className="text-muted-foreground text-sm">{props.description}</p> : null}
          </div>
          {props.children}
        </div>
      </section>
    </main>
  );
}
