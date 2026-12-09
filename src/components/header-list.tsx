// Editable HTTP headers, one name and value per row: a webhook channel's, or a monitor's request
// headers. Rows have no id of their own; their position is their identity.
import { PlusIcon, XIcon } from "@phosphor-icons/react";

import { Button } from "#/components/ui/button.tsx";
import { Input } from "#/components/ui/input.tsx";
import { m } from "#/paraglide/messages.js";

interface Header {
  readonly name: string;
  readonly value: string;
}

export function HeaderList(props: {
  readonly value: ReadonlyArray<Header>;
  readonly onChange: (headers: Array<Header>) => void;
  /** Marks a row whose header would be rejected. */
  readonly isValid?: (header: Header) => boolean;
}) {
  const set = (index: number, header: Header) =>
    props.onChange(props.value.map((current, at) => (at === index ? header : current)));
  return (
    <div className="flex flex-col gap-2">
      {props.value.map((header, index) => {
        const invalid = props.isValid !== undefined && !props.isValid(header);
        return (
          <div key={index} className="flex items-center gap-2">
            <Input
              aria-label={m.header_name()}
              placeholder={m.header_name()}
              className="font-mono"
              autoComplete="off"
              value={header.name}
              aria-invalid={invalid}
              onChange={(event) => set(index, { ...header, name: event.target.value })}
            />
            <Input
              aria-label={m.header_value()}
              placeholder={m.header_value()}
              className="font-mono"
              autoComplete="off"
              value={header.value}
              aria-invalid={invalid}
              onChange={(event) => set(index, { ...header, value: event.target.value })}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={m.header_remove()}
              onClick={() => props.onChange(props.value.filter((_, at) => at !== index))}
            >
              <XIcon />
            </Button>
          </div>
        );
      })}
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => props.onChange([...props.value, { name: "", value: "" }])}
        >
          <PlusIcon />
          {m.header_add()}
        </Button>
      </div>
    </div>
  );
}
