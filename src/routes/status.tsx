// The public status page. Anyone can open it; it shows the monitors marked public.
import { useAtomValue } from "@effect/atom-react";
import { createFileRoute } from "@tanstack/react-router";

import { DayBars } from "#/components/check-bars.tsx";
import { displayStatus, StatusDot, statusLabel } from "#/components/monitor-status.tsx";
import { Page, PageDescription, PageHeader, PageTitle } from "#/components/page.tsx";
import { ResultView } from "#/components/result-view.tsx";
import { Card, CardContent } from "#/components/ui/card.tsx";
import { Separator } from "#/components/ui/separator.tsx";
import { STATUS_PAGE_DAYS } from "#/contracts/status.ts";
import { formatDateTime, formatPercent } from "#/lib/format.ts";
import { useRefreshEvery } from "#/lib/refresh.ts";
import { statusPageAtom } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export const Route = createFileRoute("/status")({
  head: () => ({ meta: [{ title: m.status_page_title() }] }),
  component: StatusPage,
});

function StatusPage() {
  const result = useAtomValue(statusPageAtom);
  useRefreshEvery(statusPageAtom);

  return (
    <Page className="max-w-3xl">
      <ResultView result={result}>
        {(page) => {
          const down = page.monitors.filter(
            (monitor) => !monitor.paused && monitor.status === "down",
          );
          return (
            <>
              <PageHeader>
                <div className="flex flex-col gap-1">
                  <PageTitle>
                    {down.length === 0
                      ? m.status_page_all_up()
                      : m.status_page_some_down({ count: down.length })}
                  </PageTitle>
                  <PageDescription>
                    {m.status_page_updated({ time: formatDateTime(page.generatedAt) })}
                  </PageDescription>
                </div>
              </PageHeader>
              <Card>
                <CardContent className="flex flex-col gap-4">
                  {page.monitors.length === 0 && (
                    <p className="text-sm text-muted-foreground">{m.status_page_empty()}</p>
                  )}
                  {page.monitors.map((monitor, index) => (
                    <section key={monitor.id} className="flex flex-col gap-2">
                      {index > 0 && <Separator className="mb-2" />}
                      <div className="flex items-center justify-between gap-3">
                        <h2 className="flex items-center gap-2 font-medium">
                          <StatusDot status={displayStatus(monitor)} />
                          {monitor.name}
                        </h2>
                        <span className="text-sm text-muted-foreground">
                          {monitor.uptime === null
                            ? statusLabel(displayStatus(monitor))
                            : m.status_page_uptime({ uptime: formatPercent(monitor.uptime) })}
                        </span>
                      </div>
                      <DayBars
                        days={monitor.days}
                        count={STATUS_PAGE_DAYS}
                        now={page.generatedAt}
                      />
                    </section>
                  ))}
                </CardContent>
              </Card>
            </>
          );
        }}
      </ResultView>
    </Page>
  );
}
