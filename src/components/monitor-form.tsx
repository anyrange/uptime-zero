// Creating and editing a monitor: its type, then for HTTP the request it sends and the rules its
// answer must pass, for TCP the host and port it connects to, for both how often and how patiently
// it checks and whether it watches expiry, and for a heartbeat how often its job pings and how late
// a ping may be. Each field is checked against the shared schemas the server decodes with;
// the form words the problem itself (Paraglide).
//
// The form keeps every type's settings at once, so switching type and back loses nothing; only the
// chosen type's are sent.
import { GlobeIcon, HeartbeatIcon, PlugsConnectedIcon } from "@phosphor-icons/react";
import { useForm } from "@tanstack/react-form";
import * as Schema from "effect/Schema";
import { useState } from "react";

import { AssertionList } from "#/components/assertion-list.tsx";
import { HeaderList } from "#/components/header-list.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import { Switch } from "#/components/ui/switch.tsx";
import { Textarea } from "#/components/ui/textarea.tsx";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group.tsx";
import {
  BLOCKED_TCP_PORT,
  HeartbeatConfig,
  HttpConfig,
  isBodilessMethod,
  MAX_GRACE_MINUTES,
  MAX_INTERVAL_MINUTES,
  MAX_REQUEST_BODY_LENGTH,
  MAX_RETRIES,
  MAX_TIMEOUT_MS,
  MIN_GRACE_MINUTES,
  MIN_INTERVAL_MINUTES,
  MIN_TIMEOUT_MS,
  MonitorInput,
  MonitorMethod,
  MonitorType,
  RequestHeader,
  TcpConfig,
} from "#/contracts/monitors.ts";
import type { MonitorConfig } from "#/contracts/monitors.ts";
import { m } from "#/paraglide/messages.js";

/** What HTTP and TCP monitors share: how patiently they check, and whether they watch expiry. */
type ProbeSettings = Pick<HttpConfig, "timeoutMs" | "retries" | "degradedAboveMs" | "checkExpiry">;
type HttpSettings = Omit<HttpConfig, "type" | keyof ProbeSettings>;
type TcpSettings = Pick<TcpConfig, "host" | "port">;
type HeartbeatSettings = Omit<HeartbeatConfig, "type">;

const PROBE_DEFAULTS: ProbeSettings = {
  timeoutMs: 10_000,
  retries: 0,
  degradedAboveMs: null,
  checkExpiry: false,
};
const HTTP_DEFAULTS: HttpSettings = {
  url: "https://",
  method: "GET",
  headers: [],
  body: null,
  assertions: [],
};
const TCP_DEFAULTS: TcpSettings = { host: "", port: 443 };
const HEARTBEAT_DEFAULTS: HeartbeatSettings = { graceMinutes: 5 };

export const newMonitor: MonitorInput = {
  name: "",
  intervalMinutes: 5,
  config: { type: "http", ...HTTP_DEFAULTS, ...PROBE_DEFAULTS },
};

/** What the form edits: the shared fields and every type's settings. */
interface Draft {
  readonly name: string;
  readonly intervalMinutes: number;
  readonly type: MonitorType;
  readonly probe: ProbeSettings;
  readonly http: HttpSettings;
  readonly tcp: TcpSettings;
  readonly heartbeat: HeartbeatSettings;
}

const toDraft = ({ name, intervalMinutes, config }: MonitorInput): Draft => ({
  name,
  intervalMinutes,
  type: config.type,
  probe:
    config.type === "heartbeat"
      ? PROBE_DEFAULTS
      : {
          timeoutMs: config.timeoutMs,
          retries: config.retries,
          degradedAboveMs: config.degradedAboveMs,
          checkExpiry: config.checkExpiry,
        },
  http: config.type === "http" ? config : HTTP_DEFAULTS,
  tcp: config.type === "tcp" ? { host: config.host, port: config.port } : TCP_DEFAULTS,
  // A saved heartbeat also carries its token and ping times; only its settings are edited.
  heartbeat:
    config.type === "heartbeat" ? { graceMinutes: config.graceMinutes } : HEARTBEAT_DEFAULTS,
});

const toConfig = (draft: Draft): MonitorConfig => {
  switch (draft.type) {
    case "heartbeat":
      return { type: "heartbeat", ...draft.heartbeat };
    case "tcp":
      return { type: "tcp", host: draft.tcp.host, port: draft.tcp.port, ...draft.probe };
    case "http":
      return {
        type: "http",
        url: draft.http.url,
        method: draft.http.method,
        assertions: draft.http.assertions,
        headers: draft.http.headers.map((header) => ({ ...header, name: header.name.trim() })),
        // A body typed before switching to GET or HEAD is not sent.
        body: isBodilessMethod(draft.http.method) ? null : draft.http.body,
        ...draft.probe,
      };
  }
};

const TYPE_ICONS = { http: GlobeIcon, tcp: PlugsConnectedIcon, heartbeat: HeartbeatIcon } as const;
const TYPE_LABELS = {
  http: m.monitor_type_http,
  tcp: m.monitor_type_tcp,
  heartbeat: m.monitor_type_heartbeat,
} as const;
const TYPE_DESCRIPTIONS = {
  http: m.monitor_type_http_description,
  tcp: m.monitor_type_tcp_description,
  heartbeat: m.monitor_type_heartbeat_description,
} as const;

const isHeader = Schema.is(RequestHeader);
const RETRY_OPTIONS = Array.from({ length: MAX_RETRIES + 1 }, (_, count) => count);
const retriesLabel = (count: number) =>
  count === 0 ? m.monitor_retries_none() : m.monitor_retries_count({ count });

const fieldSchema = <K extends keyof typeof MonitorInput.fields>(key: K) =>
  Schema.toStandardSchemaV1(MonitorInput.fields[key]);
const httpSchema = <K extends keyof typeof HttpConfig.fields>(key: K) =>
  Schema.toStandardSchemaV1(HttpConfig.fields[key]);
const tcpSchema = <K extends keyof typeof TcpConfig.fields>(key: K) =>
  Schema.toStandardSchemaV1(TcpConfig.fields[key]);
const heartbeatSchema = <K extends keyof typeof HeartbeatConfig.fields>(key: K) =>
  Schema.toStandardSchemaV1(HeartbeatConfig.fields[key]);

export function MonitorForm(props: {
  readonly initial: MonitorInput;
  readonly submitLabel: string;
  /** Saves the monitor; resolves `false` when saving failed and the form should stay. */
  readonly onSubmit: (input: MonitorInput) => Promise<boolean>;
  readonly children?: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const form = useForm({
    defaultValues: toDraft(props.initial),
    onSubmit: async ({ value }) => {
      const input = Schema.decodeUnknownSync(MonitorInput)({
        name: value.name,
        intervalMinutes: value.intervalMinutes,
        config: toConfig(value),
      });
      setFailed(!(await props.onSubmit(input)));
    },
  });

  const intervalField = (type: MonitorType) => (
    <form.Field name="intervalMinutes" validators={{ onChange: fieldSchema("intervalMinutes") }}>
      {(field) => (
        <Field data-invalid={field.state.meta.errors.length > 0}>
          <FieldLabel htmlFor={field.name}>
            {type === "heartbeat" ? m.monitor_heartbeat_interval() : m.monitor_interval()}
          </FieldLabel>
          <Input
            id={field.name}
            type="number"
            min={MIN_INTERVAL_MINUTES}
            max={MAX_INTERVAL_MINUTES}
            value={Number.isNaN(field.state.value) ? "" : field.state.value}
            onBlur={field.handleBlur}
            onChange={(event) => field.handleChange(event.target.valueAsNumber)}
            aria-invalid={field.state.meta.errors.length > 0}
          />
          {field.state.meta.errors.length > 0 ? (
            <FieldError>
              {m.monitor_interval_invalid({
                min: MIN_INTERVAL_MINUTES,
                max: MAX_INTERVAL_MINUTES,
              })}
            </FieldError>
          ) : (
            <FieldDescription>
              {type === "heartbeat"
                ? m.monitor_heartbeat_interval_description()
                : m.monitor_interval_description()}
            </FieldDescription>
          )}
        </Field>
      )}
    </form.Field>
  );

  return (
    <form
      className="flex max-w-xl flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldGroup>
        <form.Field name="type">
          {(field) => (
            <Field>
              <FieldLabel id="monitor-type-label">{m.monitor_type()}</FieldLabel>
              <ToggleGroup
                aria-labelledby="monitor-type-label"
                variant="outline"
                spacing={0}
                value={[field.state.value]}
                onValueChange={([value]) => {
                  // Pressing the chosen type again would leave none chosen.
                  if (Schema.is(MonitorType)(value)) {
                    field.handleChange(value);
                  }
                }}
              >
                {MonitorType.literals.map((type) => {
                  const Icon = TYPE_ICONS[type];
                  return (
                    <ToggleGroupItem key={type} value={type} className="px-3">
                      <Icon />
                      {TYPE_LABELS[type]()}
                    </ToggleGroupItem>
                  );
                })}
              </ToggleGroup>
              <form.Subscribe selector={(state) => state.values.type}>
                {(type) => <FieldDescription>{TYPE_DESCRIPTIONS[type]()}</FieldDescription>}
              </form.Subscribe>
            </Field>
          )}
        </form.Field>

        <form.Field name="name" validators={{ onChange: fieldSchema("name") }}>
          {(field) => (
            <Field data-invalid={field.state.meta.errors.length > 0}>
              <FieldLabel htmlFor={field.name}>{m.monitor_name()}</FieldLabel>
              <Input
                id={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                aria-invalid={field.state.meta.errors.length > 0}
                autoFocus
              />
              {field.state.meta.errors.length > 0 && (
                <FieldError>{m.monitor_name_invalid()}</FieldError>
              )}
            </Field>
          )}
        </form.Field>

        <form.Subscribe selector={(state) => state.values.type}>
          {(type) =>
            type === "heartbeat" ? (
              <div className="grid gap-7 sm:grid-cols-2 sm:gap-4">
                {intervalField(type)}
                <form.Field
                  name="heartbeat.graceMinutes"
                  validators={{ onChange: heartbeatSchema("graceMinutes") }}
                >
                  {(field) => (
                    <Field data-invalid={field.state.meta.errors.length > 0}>
                      <FieldLabel htmlFor={field.name}>{m.monitor_grace()}</FieldLabel>
                      <Input
                        id={field.name}
                        type="number"
                        min={MIN_GRACE_MINUTES}
                        max={MAX_GRACE_MINUTES}
                        value={Number.isNaN(field.state.value) ? "" : field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(event) => field.handleChange(event.target.valueAsNumber)}
                        aria-invalid={field.state.meta.errors.length > 0}
                      />
                      {field.state.meta.errors.length > 0 ? (
                        <FieldError>
                          {m.monitor_interval_invalid({
                            min: MIN_GRACE_MINUTES,
                            max: MAX_GRACE_MINUTES,
                          })}
                        </FieldError>
                      ) : (
                        <FieldDescription>{m.monitor_grace_description()}</FieldDescription>
                      )}
                    </Field>
                  )}
                </form.Field>
              </div>
            ) : (
              <>
                {type === "tcp" ? (
                  <Field>
                    <FieldLabel htmlFor="tcp.host">{m.monitor_tcp_address()}</FieldLabel>
                    <div className="flex gap-2">
                      <form.Field name="tcp.host" validators={{ onChange: tcpSchema("host") }}>
                        {(field) => (
                          <Input
                            id={field.name}
                            aria-label={m.monitor_tcp_host()}
                            placeholder="db.example.com"
                            className="flex-1 font-mono"
                            value={field.state.value}
                            onBlur={field.handleBlur}
                            onChange={(event) => field.handleChange(event.target.value)}
                            aria-invalid={field.state.meta.errors.length > 0}
                          />
                        )}
                      </form.Field>
                      <form.Field name="tcp.port" validators={{ onChange: tcpSchema("port") }}>
                        {(field) => (
                          <Input
                            id={field.name}
                            type="number"
                            min={1}
                            max={65_535}
                            aria-label={m.monitor_tcp_port()}
                            className="w-28 font-mono"
                            value={Number.isNaN(field.state.value) ? "" : field.state.value}
                            onBlur={field.handleBlur}
                            onChange={(event) => field.handleChange(event.target.valueAsNumber)}
                            aria-invalid={field.state.meta.errors.length > 0}
                          />
                        )}
                      </form.Field>
                    </div>
                    <form.Subscribe
                      selector={(state) => ({
                        host: state.fieldMeta["tcp.host"]?.errors.length ?? 0,
                        port: state.fieldMeta["tcp.port"]?.errors.length ?? 0,
                        blocked: state.values.tcp.port === BLOCKED_TCP_PORT,
                      })}
                    >
                      {(errors) =>
                        errors.host > 0 ? (
                          <FieldError>{m.monitor_tcp_host_invalid()}</FieldError>
                        ) : errors.port > 0 ? (
                          <FieldError>
                            {errors.blocked
                              ? m.monitor_tcp_port_blocked()
                              : m.monitor_tcp_port_invalid()}
                          </FieldError>
                        ) : (
                          <FieldDescription>{m.monitor_tcp_description()}</FieldDescription>
                        )
                      }
                    </form.Subscribe>
                  </Field>
                ) : (
                  <>
                    <Field>
                      <FieldLabel htmlFor="http.url">{m.monitor_request()}</FieldLabel>
                      <div className="flex gap-2">
                        <form.Field name="http.method">
                          {(field) => (
                            <Select
                              value={field.state.value}
                              onValueChange={(value) => {
                                if (Schema.is(MonitorMethod)(value)) {
                                  field.handleChange(value);
                                }
                              }}
                            >
                              <SelectTrigger
                                aria-label={m.monitor_method()}
                                className="w-28 font-mono"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {MonitorMethod.literals.map((method) => (
                                  <SelectItem key={method} value={method} className="font-mono">
                                    {method}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        </form.Field>
                        <form.Field name="http.url" validators={{ onChange: httpSchema("url") }}>
                          {(field) => (
                            <Input
                              id={field.name}
                              type="url"
                              inputMode="url"
                              aria-label={m.monitor_url()}
                              className="flex-1 font-mono"
                              value={field.state.value}
                              onBlur={field.handleBlur}
                              onChange={(event) => field.handleChange(event.target.value)}
                              aria-invalid={field.state.meta.errors.length > 0}
                            />
                          )}
                        </form.Field>
                      </div>
                      <form.Subscribe
                        selector={(state) => state.fieldMeta["http.url"]?.errors.length ?? 0}
                      >
                        {(errors) =>
                          errors > 0 && <FieldError>{m.monitor_url_invalid()}</FieldError>
                        }
                      </form.Subscribe>
                    </Field>

                    <form.Field
                      name="http.headers"
                      validators={{ onChange: httpSchema("headers") }}
                    >
                      {(field) => (
                        <FieldSet data-invalid={field.state.meta.errors.length > 0}>
                          <FieldLegend variant="label">{m.monitor_headers()}</FieldLegend>
                          <FieldDescription>{m.monitor_headers_description()}</FieldDescription>
                          <HeaderList
                            value={field.state.value}
                            onChange={(headers) => field.handleChange(headers)}
                            isValid={(header) => isHeader({ ...header, name: header.name.trim() })}
                          />
                          {field.state.meta.errors.length > 0 && (
                            <FieldError>{m.monitor_headers_invalid()}</FieldError>
                          )}
                        </FieldSet>
                      )}
                    </form.Field>

                    <form.Subscribe
                      selector={(state) => isBodilessMethod(state.values.http.method)}
                    >
                      {(bodiless) =>
                        !bodiless && (
                          <form.Field
                            name="http.body"
                            validators={{ onChange: httpSchema("body") }}
                          >
                            {(field) => (
                              <Field data-invalid={field.state.meta.errors.length > 0}>
                                <FieldLabel htmlFor={field.name}>{m.monitor_body()}</FieldLabel>
                                <Textarea
                                  id={field.name}
                                  className="font-mono"
                                  rows={4}
                                  value={field.state.value ?? ""}
                                  onBlur={field.handleBlur}
                                  onChange={(event) =>
                                    field.handleChange(
                                      event.target.value === "" ? null : event.target.value,
                                    )
                                  }
                                  aria-invalid={field.state.meta.errors.length > 0}
                                />
                                {field.state.meta.errors.length > 0 ? (
                                  <FieldError>
                                    {m.monitor_body_invalid({ max: MAX_REQUEST_BODY_LENGTH })}
                                  </FieldError>
                                ) : (
                                  <FieldDescription>
                                    {m.monitor_body_description()}
                                  </FieldDescription>
                                )}
                              </Field>
                            )}
                          </form.Field>
                        )
                      }
                    </form.Subscribe>

                    <form.Field
                      name="http.assertions"
                      validators={{ onChange: httpSchema("assertions") }}
                    >
                      {(field) => (
                        <FieldSet data-invalid={field.state.meta.errors.length > 0}>
                          <FieldLegend variant="label">{m.monitor_assertions()}</FieldLegend>
                          <FieldDescription>{m.monitor_assertions_description()}</FieldDescription>
                          <AssertionList
                            value={field.state.value}
                            onChange={(rules) => field.handleChange(rules)}
                          />
                          {field.state.meta.errors.length > 0 && (
                            <FieldError>{m.monitor_assertions_invalid()}</FieldError>
                          )}
                        </FieldSet>
                      )}
                    </form.Field>
                  </>
                )}

                <div className="grid gap-7 sm:grid-cols-3 sm:gap-4">
                  {intervalField(type)}

                  <form.Field
                    name="probe.timeoutMs"
                    validators={{ onChange: httpSchema("timeoutMs") }}
                  >
                    {(field) => (
                      <Field data-invalid={field.state.meta.errors.length > 0}>
                        <FieldLabel htmlFor={field.name}>{m.monitor_timeout()}</FieldLabel>
                        <Input
                          id={field.name}
                          type="number"
                          min={MIN_TIMEOUT_MS / 1000}
                          max={MAX_TIMEOUT_MS / 1000}
                          value={Number.isNaN(field.state.value) ? "" : field.state.value / 1000}
                          onBlur={field.handleBlur}
                          onChange={(event) =>
                            field.handleChange(Math.round(event.target.valueAsNumber * 1000))
                          }
                          aria-invalid={field.state.meta.errors.length > 0}
                        />
                        {field.state.meta.errors.length > 0 && (
                          <FieldError>
                            {m.monitor_timeout_invalid({
                              min: MIN_TIMEOUT_MS / 1000,
                              max: MAX_TIMEOUT_MS / 1000,
                            })}
                          </FieldError>
                        )}
                      </Field>
                    )}
                  </form.Field>

                  <form.Field
                    name="probe.degradedAboveMs"
                    validators={{ onChange: httpSchema("degradedAboveMs") }}
                  >
                    {(field) => (
                      <Field data-invalid={field.state.meta.errors.length > 0}>
                        <FieldLabel htmlFor={field.name}>{m.monitor_degraded_above()}</FieldLabel>
                        <Input
                          id={field.name}
                          type="number"
                          min={1}
                          max={MAX_TIMEOUT_MS}
                          value={
                            field.state.value === null || Number.isNaN(field.state.value)
                              ? ""
                              : field.state.value
                          }
                          onBlur={field.handleBlur}
                          onChange={(event) =>
                            field.handleChange(
                              event.target.value === "" ? null : event.target.valueAsNumber,
                            )
                          }
                          aria-invalid={field.state.meta.errors.length > 0}
                        />
                        {field.state.meta.errors.length > 0 ? (
                          <FieldError>
                            {m.monitor_degraded_above_invalid({ max: MAX_TIMEOUT_MS })}
                          </FieldError>
                        ) : (
                          <FieldDescription>
                            {m.monitor_degraded_above_description()}
                          </FieldDescription>
                        )}
                      </Field>
                    )}
                  </form.Field>
                </div>

                <form.Field name="probe.retries">
                  {(field) => (
                    <Field>
                      <FieldLabel htmlFor={field.name}>{m.monitor_retries()}</FieldLabel>
                      <Select
                        value={String(field.state.value)}
                        onValueChange={(value) => field.handleChange(Number(value))}
                      >
                        <SelectTrigger id={field.name} className="w-40">
                          <SelectValue>{retriesLabel(field.state.value)}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {RETRY_OPTIONS.map((count) => (
                            <SelectItem key={count} value={String(count)}>
                              {retriesLabel(count)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FieldDescription>{m.monitor_retries_description()}</FieldDescription>
                    </Field>
                  )}
                </form.Field>

                <form.Field name="probe.checkExpiry">
                  {(field) => (
                    <Field orientation="horizontal">
                      <FieldContent>
                        <FieldLabel htmlFor={field.name}>{m.monitor_check_expiry()}</FieldLabel>
                        <FieldDescription>
                          {type === "tcp"
                            ? m.monitor_check_expiry_tcp_description()
                            : m.monitor_check_expiry_description()}
                        </FieldDescription>
                      </FieldContent>
                      <Switch
                        id={field.name}
                        checked={field.state.value}
                        onCheckedChange={(checked) => field.handleChange(checked)}
                      />
                    </Field>
                  )}
                </form.Field>
              </>
            )
          }
        </form.Subscribe>
      </FieldGroup>

      {failed && <p className="text-sm text-destructive">{m.monitor_save_failed()}</p>}

      <div className="flex items-center gap-2">
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
          {([canSubmit, isSubmitting]) => (
            <Button type="submit" disabled={!canSubmit || isSubmitting}>
              {props.submitLabel}
            </Button>
          )}
        </form.Subscribe>
        {props.children}
      </div>
    </form>
  );
}
