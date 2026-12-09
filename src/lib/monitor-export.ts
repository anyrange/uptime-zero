// The monitors file the settings page downloads and reads back: definitions only, no history.
// Definitions include request headers, so the file can hold credentials.
import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";

import { MonitorExport } from "#/contracts/monitors.ts";
import type { Monitor } from "#/contracts/monitors.ts";

export function toMonitorExport(monitors: ReadonlyArray<Monitor>): MonitorExport {
  return {
    version: 1,
    monitors: monitors.map((monitor) => ({
      name: monitor.name,
      url: monitor.url,
      method: monitor.method,
      intervalMinutes: monitor.intervalMinutes,
      timeoutMs: monitor.timeoutMs,
      headers: monitor.headers,
      body: monitor.body,
      assertions: monitor.assertions,
      retries: monitor.retries,
      degradedAboveMs: monitor.degradedAboveMs,
    })),
  };
}

/** Saves `file` as a JSON download named after today's date. */
export function downloadMonitorExport(file: MonitorExport, now: Date): void {
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `uptime-zero-monitors-${now.toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

/** The file's monitors, or `undefined` when it is not JSON or not an export. */
export async function readMonitorExport(file: File): Promise<MonitorExport | undefined> {
  let json: unknown;
  try {
    json = JSON.parse(await file.text());
  } catch {
    return undefined;
  }
  const decoded = Schema.decodeUnknownExit(MonitorExport)(json);
  return Exit.isSuccess(decoded) ? decoded.value : undefined;
}
