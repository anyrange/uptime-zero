// A titled block of a page: a label with an optional count and hint, then its content. An empty
// section shows one dashed row instead (DESIGN.md, "Section with count").
import { cn } from "cn";

export function Section(props: {
  readonly children: React.ReactNode;
  readonly className?: string;
}) {
  return <section className={cn("flex flex-col gap-3", props.className)}>{props.children}</section>;
}

export function SectionHeader(props: { readonly children: React.ReactNode }) {
  return <div className="flex min-h-6 items-center gap-2">{props.children}</div>;
}

export function SectionTitle(props: { readonly children: React.ReactNode }) {
  return <h2 className="text-sm font-medium">{props.children}</h2>;
}

export function SectionCount(props: { readonly children: React.ReactNode }) {
  return (
    <span className="rounded-full bg-muted px-1.5 font-mono text-[11px] leading-4 text-muted-foreground tabular-nums">
      {props.children}
    </span>
  );
}

/** Right-aligned note about what the section holds. */
export function SectionHint(props: { readonly children: React.ReactNode }) {
  return <span className="ml-auto text-xs text-muted-foreground">{props.children}</span>;
}

/** The whole content of an empty section: an icon, a title and a hint in a dashed row. */
export function EmptyRow(props: { readonly children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-dashed px-3 py-2.5 text-sm [&_svg]:size-4 [&_svg]:shrink-0">
      {props.children}
    </div>
  );
}

export function EmptyRowHint(props: { readonly children: React.ReactNode }) {
  return <span className="text-muted-foreground">{props.children}</span>;
}
