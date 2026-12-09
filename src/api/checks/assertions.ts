// Whether a response passes a monitor's "Up when" rules. Pure, so every rule is tested without a
// network. Failure reasons name the rule, never a request header, and quote the response only as
// far as the admin's own rule does.
import type { Assertion, CheckOutcome } from "#/contracts/monitors.ts";

/** The most of a response body a check reads; past it, body rules see only the first 1 MB. */
export const MAX_BODY_BYTES = 1_048_576;

export interface ProbeResponse {
  readonly status: number;
  /** Time to the response headers. */
  readonly latencyMs: number;
  /** The body (up to `MAX_BODY_BYTES`), or `null` when no rule needed it. */
  readonly body: string | null;
}

export interface Verdict {
  readonly outcome: CheckOutcome;
  /** Why the check is down; `null` when it passed. */
  readonly error: string | null;
}

/** Body rules cost a read and CPU to scan, so the probe reads the body only for them. */
export const needsBody = (assertions: ReadonlyArray<Assertion>) =>
  assertions.some((rule) => rule.type === "body" || rule.type === "json");

/**
 * The value at a dotted path (`data.items.0.id`) as text: a string as is, anything else as JSON.
 * `undefined` when the path leads nowhere.
 */
export function textAt(json: unknown, path: string): string | undefined {
  let current = json;
  for (const key of path.split(".")) {
    if (Array.isArray(current) && /^\d+$/.test(key)) {
      current = current[Number(key)];
    } else if (typeof current === "object" && current !== null && Object.hasOwn(current, key)) {
      current = Object.getOwnPropertyDescriptor(current, key)?.value;
    } else {
      return undefined;
    }
  }
  if (current === undefined) {
    return undefined;
  }
  return typeof current === "string" ? current : JSON.stringify(current);
}

const parseJson = (text: string): { readonly value: unknown } | undefined => {
  try {
    return { value: JSON.parse(text) };
  } catch {
    return undefined;
  }
};

/** Why `rule` fails for `response`, or `null` when it passes. */
function failure(
  rule: Assertion,
  response: ProbeResponse,
  json: () => { readonly value: unknown } | undefined,
): string | null {
  switch (rule.type) {
    case "status":
      return response.status >= rule.min && response.status <= rule.max
        ? null
        : `HTTP ${response.status}`;
    case "latency":
      return response.latencyMs < rule.belowMs
        ? null
        : `Took ${response.latencyMs} ms, limit ${rule.belowMs} ms`;
    case "body": {
      const found = (response.body ?? "").includes(rule.value);
      if (rule.operator === "contains") {
        return found ? null : `Body does not contain "${rule.value}"`;
      }
      return found ? `Body contains "${rule.value}"` : null;
    }
    case "json": {
      const parsed = json();
      if (parsed === undefined) {
        return "Body is not JSON";
      }
      return textAt(parsed.value, rule.path) === rule.value
        ? null
        : `${rule.path} does not equal ${rule.value}`;
    }
  }
}

/**
 * The verdict on one response: down at the first failing rule, otherwise up, or degraded when it
 * took longer than `degradedAboveMs`. Without a status rule, 2xx and 3xx pass.
 */
export function evaluate(
  rules: {
    readonly assertions: ReadonlyArray<Assertion>;
    readonly degradedAboveMs: number | null;
  },
  response: ProbeResponse,
): Verdict {
  const assertions: ReadonlyArray<Assertion> = rules.assertions.some(
    (rule) => rule.type === "status",
  )
    ? rules.assertions
    : [{ type: "status", min: 200, max: 399 }, ...rules.assertions];
  // Parsed at most once, and only when a JSON rule asks.
  let json: { readonly value: unknown } | undefined | null = null;
  const parseOnce = () => {
    if (json === null) {
      json = parseJson(response.body ?? "");
    }
    return json;
  };
  for (const rule of assertions) {
    const error = failure(rule, response, parseOnce);
    if (error !== null) {
      return { outcome: "down", error };
    }
  }
  const slow = rules.degradedAboveMs !== null && response.latencyMs > rules.degradedAboveMs;
  return { outcome: slow ? "degraded" : "up", error: null };
}
