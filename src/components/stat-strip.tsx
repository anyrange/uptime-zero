// Headline numbers in one bordered panel of equal cells: a label over a mono value.
import { cn } from "cn";

export function StatStrip(props: {
  readonly children: React.ReactNode;
  readonly className?: string;
}) {
  return (
    <dl
      className={cn(
        "grid grid-cols-2 overflow-hidden rounded-lg border sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none",
        // Hairlines between cells, whichever way they wrap.
        "divide-border max-sm:[&>*:nth-child(odd)]:border-r max-sm:[&>*:nth-child(n+3)]:border-t sm:divide-x",
        props.className,
      )}
    >
      {props.children}
    </dl>
  );
}

export function Stat(props: { readonly children: React.ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-1 px-4 py-3">{props.children}</div>;
}

export function StatLabel(props: { readonly children: React.ReactNode }) {
  return (
    <dt className="flex items-center gap-1.5 truncate text-sm text-muted-foreground">
      {props.children}
    </dt>
  );
}

export function StatValue(props: { readonly children: React.ReactNode }) {
  return <dd className="font-mono text-base tabular-nums">{props.children}</dd>;
}
