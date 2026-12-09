// A monitor's "Up when" rules, one per row: what the rule checks, then its comparison and value.
// Changing a row's kind starts it over from that kind's default. Rows have no id of their own;
// their position is their identity.
import { PlusIcon, XIcon } from "@phosphor-icons/react";
import * as Schema from "effect/Schema";

import { Button } from "#/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "#/components/ui/input-group.tsx";
import { Input } from "#/components/ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import { Assertion, MAX_ASSERTIONS } from "#/contracts/monitors.ts";
import type { AssertionType } from "#/contracts/monitors.ts";
import { m } from "#/paraglide/messages.js";

const TYPES: ReadonlyArray<AssertionType> = ["status", "body", "json", "latency"];

const typeLabel = (type: AssertionType) =>
  ({
    status: m.assertion_status(),
    body: m.assertion_body(),
    json: m.assertion_json(),
    latency: m.assertion_latency(),
  })[type];

/** Where a new rule of each kind starts. */
const defaults = {
  status: { type: "status", min: 200, max: 299 },
  body: { type: "body", operator: "contains", value: "" },
  json: { type: "json", path: "", value: "" },
  latency: { type: "latency", belowMs: 2000 },
} satisfies { readonly [K in AssertionType]: Extract<Assertion, { type: K }> };

const isAssertion = Schema.is(Assertion);
const isType = (value: unknown): value is AssertionType => TYPES.some((type) => type === value);

/** A number input's value: blank while the field is empty (`NaN`). */
const shown = (value: number) => (Number.isNaN(value) ? "" : value);

function Connective(props: { readonly children: React.ReactNode }) {
  return <span className="shrink-0 text-sm text-muted-foreground">{props.children}</span>;
}

function AssertionRow(props: {
  readonly value: Assertion;
  readonly onChange: (rule: Assertion) => void;
  readonly onRemove: () => void;
}) {
  const rule = props.value;
  const invalid = !isAssertion(rule);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={rule.type}
        onValueChange={(type) => {
          if (isType(type) && type !== rule.type) {
            props.onChange(defaults[type]);
          }
        }}
      >
        <SelectTrigger aria-label={m.assertion_type()} className="w-36">
          <SelectValue>{typeLabel(rule.type)}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {TYPES.map((type) => (
            <SelectItem key={type} value={type}>
              {typeLabel(type)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {rule.type === "status" && (
        <>
          <Connective>{m.assertion_between()}</Connective>
          <Input
            type="number"
            min={100}
            max={599}
            aria-label={m.assertion_status_min()}
            aria-invalid={invalid}
            className="w-20 font-mono"
            value={shown(rule.min)}
            onChange={(event) => props.onChange({ ...rule, min: event.target.valueAsNumber })}
          />
          <Connective>{m.assertion_and()}</Connective>
          <Input
            type="number"
            min={100}
            max={599}
            aria-label={m.assertion_status_max()}
            aria-invalid={invalid}
            className="w-20 font-mono"
            value={shown(rule.max)}
            onChange={(event) => props.onChange({ ...rule, max: event.target.valueAsNumber })}
          />
        </>
      )}

      {rule.type === "body" && (
        <>
          <Select
            value={rule.operator}
            onValueChange={(operator) => {
              if (operator === "contains" || operator === "not-contains") {
                props.onChange({ ...rule, operator });
              }
            }}
          >
            <SelectTrigger aria-label={m.assertion_operator()} className="w-40">
              <SelectValue>
                {rule.operator === "contains" ? m.assertion_contains() : m.assertion_not_contains()}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="contains">{m.assertion_contains()}</SelectItem>
              <SelectItem value="not-contains">{m.assertion_not_contains()}</SelectItem>
            </SelectContent>
          </Select>
          <Input
            aria-label={m.assertion_text()}
            aria-invalid={invalid}
            className="min-w-32 flex-1 font-mono"
            value={rule.value}
            onChange={(event) => props.onChange({ ...rule, value: event.target.value })}
          />
        </>
      )}

      {rule.type === "json" && (
        <>
          <Input
            aria-label={m.assertion_path()}
            aria-invalid={invalid}
            placeholder="data.status"
            className="min-w-28 flex-1 font-mono"
            value={rule.path}
            onChange={(event) => props.onChange({ ...rule, path: event.target.value })}
          />
          <Connective>{m.assertion_equals()}</Connective>
          <Input
            aria-label={m.assertion_expected()}
            aria-invalid={invalid}
            placeholder="ok"
            className="min-w-24 flex-1 font-mono"
            value={rule.value}
            onChange={(event) => props.onChange({ ...rule, value: event.target.value })}
          />
        </>
      )}

      {rule.type === "latency" && (
        <>
          <Connective>{m.assertion_under()}</Connective>
          <InputGroup className="w-32">
            <InputGroupInput
              type="number"
              min={1}
              aria-label={m.assertion_latency_limit()}
              aria-invalid={invalid}
              className="font-mono"
              value={shown(rule.belowMs)}
              onChange={(event) => props.onChange({ ...rule, belowMs: event.target.valueAsNumber })}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupText>{m.unit_ms()}</InputGroupText>
            </InputGroupAddon>
          </InputGroup>
        </>
      )}

      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="ml-auto"
        aria-label={m.monitor_assertion_remove()}
        onClick={props.onRemove}
      >
        <XIcon />
      </Button>
    </div>
  );
}

export function AssertionList(props: {
  readonly value: ReadonlyArray<Assertion>;
  readonly onChange: (rules: Array<Assertion>) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      {props.value.map((rule, index) => (
        <AssertionRow
          key={index}
          value={rule}
          onChange={(next) =>
            props.onChange(props.value.map((current, at) => (at === index ? next : current)))
          }
          onRemove={() => props.onChange(props.value.filter((_, at) => at !== index))}
        />
      ))}
      {props.value.length < MAX_ASSERTIONS && (
        <div>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button type="button" variant="outline" size="sm" />}>
              <PlusIcon />
              {m.monitor_assertion_add()}
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {TYPES.map((type) => (
                <DropdownMenuItem
                  key={type}
                  onClick={() => props.onChange([...props.value, defaults[type]])}
                >
                  {typeLabel(type)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  );
}
