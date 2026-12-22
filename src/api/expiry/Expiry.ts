// The daily expiry check: when the domains and TLS certificates that monitors watch expire, and an
// alert as each nears it (`rule.ts`). The daily cron runs it after the rollups (App.ts).
//
// A domain's date comes from its registry over RDAP: IANA's bootstrap file names the TLD's server
// (`rdap.ts`). A certificate's comes from the server itself, from the Certificate message of a TLS
// 1.2 handshake read over a raw socket (`tls.ts`). Each lookup is one subrequest, and so is the
// bootstrap file, so one run checks at most `MAX_EXPIRY_CHECKS_PER_RUN`, those checked longest ago
// first; the rest wait for the next day. A failed lookup keeps the last date but shows the reason
// instead of it, and never alerts.
import { and, eq, inArray } from "drizzle-orm";
import * as Context from "effect/Context";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";

import type { ExpiryKind } from "#/contracts/monitors.ts";

import { probeConfig } from "../monitors/rows.ts";
import { chunksForQuery } from "../persistence/chunks.ts";
import { batch, Db } from "../persistence/Database.ts";
import type { BatchQuery } from "../persistence/Database.ts";
import { deliveries, expiryChecks, monitorChannels, monitors } from "../persistence/schema.ts";
import { Sockets } from "../sockets/Sockets.ts";
import { BOOTSTRAP_URL, parseBootstrap, parseRdapDomain, rdapUrl } from "./rdap.ts";
import type { RdapServers } from "./rdap.ts";
import { certificateAddress, expiryAlert, expiryTargets } from "./rule.ts";
import { clientHello, readCertificate, readServerFlight } from "./tls.ts";

/**
 * Lookups per run, plus the bootstrap file: well inside the free plan's 50 subrequests per
 * invocation, with room for an RDAP server that redirects.
 */
export const MAX_EXPIRY_CHECKS_PER_RUN = 30;
const LOOKUP_TIMEOUT = Duration.seconds(10);
const CONCURRENCY = 6;
const HOUR = 3_600_000;
/** A rerun of the daily cron on the same day does not look the same things up again. */
const RECHECK_AFTER = 20 * HOUR;

type Reading =
  | { readonly ok: true; readonly expiresAt: number; readonly detail: string | null }
  | { readonly ok: false; readonly reason: string };

const failed = (reason: string): Reading => ({ ok: false, reason });

/**
 * The bootstrap file changes a few times a month; an isolate that runs the cron again within a
 * day reuses it. Plain data, so keeping it across events is allowed.
 */
let bootstrapCache: { readonly at: number; readonly servers: RdapServers } | undefined;

export class Expiry extends Context.Service<
  Expiry,
  {
    /** Checks the watched domains and certificates due at `now` and queues the alerts they call for. */
    readonly checkDue: (now: number) => Effect.Effect<{ readonly checked: number }>;
  }
>()("uptime-zero/expiry/Expiry") {}

const make = Effect.gen(function* () {
  const db = yield* Db;
  const client = yield* HttpClient.HttpClient;
  const sockets = yield* Sockets;

  const getJson = (url: string) =>
    client.execute(HttpClientRequest.get(url, { acceptJson: true })).pipe(
      Effect.flatMap((response) =>
        response.status === 200
          ? response.json.pipe(Effect.map((json) => ({ status: 200, json })))
          : Effect.succeed({ status: response.status, json: null }),
      ),
      Effect.timeoutOption(LOOKUP_TIMEOUT),
    );

  const rdapServers = Effect.fn("Expiry.rdapServers")(function* (now: number) {
    if (bootstrapCache !== undefined && now - bootstrapCache.at < RECHECK_AFTER) {
      return bootstrapCache.servers;
    }
    const answer = yield* getJson(BOOTSTRAP_URL).pipe(Effect.option);
    const servers =
      Option.isSome(answer) && Option.isSome(answer.value)
        ? parseBootstrap(answer.value.value.json)
        : undefined;
    if (servers !== undefined) {
      bootstrapCache = { at: now, servers };
    }
    return servers;
  });

  const readDomain = Effect.fn("Expiry.readDomain")(function* (
    domain: string,
    servers: RdapServers | undefined,
  ) {
    if (servers === undefined) {
      return failed("IANA's RDAP directory could not be read");
    }
    const url = rdapUrl(servers, domain);
    if (url === null) {
      return failed(`.${domain.slice(domain.lastIndexOf(".") + 1)} has no RDAP server`);
    }
    const answer = yield* getJson(url).pipe(Effect.option);
    if (Option.isNone(answer)) {
      return failed("The RDAP server could not be reached");
    }
    if (Option.isNone(answer.value)) {
      return failed("The RDAP server did not answer in time");
    }
    const { status, json } = answer.value.value;
    if (status === 404) {
      return failed(`The registry does not know ${domain}`);
    }
    if (status !== 200) {
      return failed(`The RDAP server answered HTTP ${status}`);
    }
    const parsed = parseRdapDomain(json);
    return parsed.ok
      ? ({ ok: true, expiresAt: parsed.expiresAt, detail: parsed.registrar } as const)
      : failed(parsed.reason);
  });

  const readTls = Effect.fn("Expiry.readTls")(function* (target: string) {
    const address = certificateAddress(target);
    const hello = clientHello(address.hostname, crypto.getRandomValues(new Uint8Array(32)));
    const answer = yield* sockets
      .exchange(address, hello, (bytes) => readServerFlight(bytes).type !== "more")
      .pipe(Effect.timeoutOption(LOOKUP_TIMEOUT), Effect.result);
    if (answer._tag === "Failure") {
      return failed(answer.failure.message);
    }
    if (Option.isNone(answer.success)) {
      return failed("The server did not answer in time");
    }
    const flight = readServerFlight(answer.success.value);
    if (flight.type === "more") {
      return failed("The server hung up before sending its certificate");
    }
    if (flight.type === "failed") {
      return failed(flight.reason);
    }
    const certificate = readCertificate(flight.der);
    return certificate.ok
      ? ({ ok: true, expiresAt: certificate.expiresAt, detail: certificate.issuer } as const)
      : failed(certificate.reason);
  });

  const checkDue = Effect.fn("Expiry.checkDue")(function* (now: number) {
    const watching = yield* db
      .select()
      .from(monitors)
      .where(
        and(
          eq(monitors.checkExpiry, true),
          eq(monitors.paused, false),
          inArray(monitors.type, ["http", "tcp"]),
        ),
      );
    const watched = new Map<
      string,
      { kind: ExpiryKind; target: string; monitorIds: Array<string> }
    >();
    for (const monitor of watching) {
      for (const { kind, target } of expiryTargets(probeConfig(monitor))) {
        const key = `${kind} ${target}`;
        const entry = watched.get(key) ?? { kind, target, monitorIds: [] };
        entry.monitorIds.push(monitor.id);
        watched.set(key, entry);
      }
    }

    // Drop what no monitor watches any more, so a renamed host does not linger.
    const rows = yield* db.select().from(expiryChecks);
    const stored = new Map(rows.map((row) => [`${row.kind} ${row.target}`, row]));
    const unwatched = rows.filter((row) => !watched.has(`${row.kind} ${row.target}`));
    if (unwatched.length > 0) {
      yield* batch(
        db,
        unwatched.map((row) =>
          db
            .delete(expiryChecks)
            .where(and(eq(expiryChecks.kind, row.kind), eq(expiryChecks.target, row.target))),
        ),
      );
    }

    const due = [...watched.entries()]
      .map(([key, entry]) => ({ ...entry, row: stored.get(key) }))
      .filter((entry) => (entry.row?.checkedAt ?? 0) <= now - RECHECK_AFTER)
      .sort((a, b) => (a.row?.checkedAt ?? 0) - (b.row?.checkedAt ?? 0))
      .slice(0, MAX_EXPIRY_CHECKS_PER_RUN);
    if (due.length === 0) {
      return { checked: 0 };
    }

    const servers = due.some((entry) => entry.kind === "domain")
      ? yield* rdapServers(now)
      : undefined;
    const readings = yield* Effect.forEach(
      due,
      (entry) =>
        entry.kind === "domain" ? readDomain(entry.target, servers) : readTls(entry.target),
      { concurrency: CONCURRENCY },
    );

    const writes: Array<BatchQuery> = [];
    const alerts: Array<{ entry: (typeof due)[number]; expiresAt: number }> = [];
    due.forEach((entry, index) => {
      const reading = readings[index];
      if (reading === undefined) {
        return;
      }
      const previous = {
        expiresAt: entry.row?.expiresAt ?? null,
        alertedDays: entry.row?.alertedDays ?? null,
      };
      const values = reading.ok
        ? (() => {
            const next = expiryAlert(entry.kind, previous, reading.expiresAt, now);
            if (next.alert !== null) {
              alerts.push({ entry, expiresAt: reading.expiresAt });
            }
            return {
              expiresAt: reading.expiresAt,
              detail: reading.detail,
              error: null,
              alertedDays: next.alertedDays,
            };
          })()
        : { ...previous, detail: entry.row?.detail ?? null, error: reading.reason };
      writes.push(
        db
          .insert(expiryChecks)
          .values({ kind: entry.kind, target: entry.target, ...values, checkedAt: now })
          .onConflictDoUpdate({
            target: [expiryChecks.kind, expiryChecks.target],
            set: { ...values, checkedAt: now },
          }),
      );
    });

    if (alerts.length > 0) {
      const links = (yield* Effect.forEach(
        chunksForQuery(
          alerts.flatMap(({ entry }) => entry.monitorIds),
          1,
        ),
        (monitorIds) =>
          db.select().from(monitorChannels).where(inArray(monitorChannels.monitorId, monitorIds)),
        { concurrency: "unbounded" },
      )).flat();
      for (const { entry, expiresAt } of alerts) {
        // One alert per channel, even when it hears from several monitors watching this target.
        const byChannel = new Map<string, string>();
        for (const link of links) {
          if (entry.monitorIds.includes(link.monitorId) && !byChannel.has(link.channelId)) {
            byChannel.set(link.channelId, link.monitorId);
          }
        }
        // Seven parameters a row: the six values and `attempts`' default.
        for (const chunk of chunksForQuery([...byChannel], 7)) {
          writes.push(
            db.insert(deliveries).values(
              chunk.map(([channelId, monitorId]) => ({
                channelId,
                monitorId,
                status: "expiring" as const,
                at: now,
                expiry: { kind: entry.kind, target: entry.target, expiresAt },
                nextAttemptAt: now,
              })),
            ),
          );
        }
      }
    }
    yield* batch(db, writes);
    return { checked: due.length };
  }, Effect.orDie);

  return Expiry.of({ checkDue });
});

export const layer = Layer.effect(Expiry, make);
