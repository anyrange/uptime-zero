// The frame of every screen: a header with the title and its actions, then the content.
import { cn } from "cn";

export function Page(props: { readonly children: React.ReactNode; readonly className?: string }) {
  return (
    <main
      className={cn(
        "mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 md:px-8",
        props.className,
      )}
    >
      {props.children}
    </main>
  );
}

export function PageHeader(props: { readonly children: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      {props.children}
    </header>
  );
}

/** The title and description, stacked on the left of the header. */
export function PageHeading(props: { readonly children: React.ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-1">{props.children}</div>;
}

export function PageTitle(props: { readonly children: React.ReactNode }) {
  return <h1 className="text-lg font-medium">{props.children}</h1>;
}

export function PageDescription(props: { readonly children: React.ReactNode }) {
  return <p className="truncate font-mono text-sm text-muted-foreground">{props.children}</p>;
}

export function PageActions(props: { readonly children: React.ReactNode }) {
  return <div className="flex items-center gap-2">{props.children}</div>;
}
