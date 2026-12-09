// The settings page's panels: bordered rows, each a label and description beside its control.
import { cn } from "cn";

export function SettingsPanel(props: { readonly children: React.ReactNode }) {
  return <div className="divide-y overflow-hidden rounded-lg border">{props.children}</div>;
}

export function SettingsRow(props: {
  readonly children: React.ReactNode;
  readonly className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between",
        props.className,
      )}
    >
      {props.children}
    </div>
  );
}

/** The row's title and description. */
export function SettingsRowText(props: { readonly children: React.ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-1">{props.children}</div>;
}

export function SettingsRowTitle(props: { readonly children: React.ReactNode }) {
  return <h3 className="text-sm font-medium">{props.children}</h3>;
}

export function SettingsRowDescription(props: { readonly children: React.ReactNode }) {
  return <p className="max-w-md text-sm text-muted-foreground">{props.children}</p>;
}

export function SettingsRowControl(props: { readonly children: React.ReactNode }) {
  return <div className="shrink-0">{props.children}</div>;
}

/** A panel's footer, holding its save button. */
export function SettingsPanelFooter(props: { readonly children: React.ReactNode }) {
  return <div className="flex justify-end bg-card px-4 py-3">{props.children}</div>;
}
