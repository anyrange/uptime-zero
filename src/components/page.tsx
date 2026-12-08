// The frame of every screen: a header with the title and its actions, then the content.
import { cn } from "cn";

export function Page(props: { readonly children: React.ReactNode; readonly className?: string }) {
  return (
    <main className={cn("mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8", props.className)}>
      {props.children}
    </main>
  );
}

export function PageHeader(props: { readonly children: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">{props.children}</header>
  );
}

export function PageTitle(props: { readonly children: React.ReactNode }) {
  return <h1 className="text-2xl font-semibold tracking-tight">{props.children}</h1>;
}

export function PageDescription(props: { readonly children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{props.children}</p>;
}

export function PageActions(props: { readonly children: React.ReactNode }) {
  return <div className="flex items-center gap-2">{props.children}</div>;
}
