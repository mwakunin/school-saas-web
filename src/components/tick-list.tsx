import type { ReactNode } from "react";

import { Tick } from "./field";

/** Everybody a job of many is for, each with a tick to leave them out of it. */
export function TickList<T>({ legend, hint, all, idOf, labelOf, hintOf, out, onChange, disabled, tried }: {
  legend: string;
  hint?: ReactNode;
  all: T[];
  idOf: (one: T) => string;
  labelOf: (one: T) => string;
  hintOf?: (one: T) => string | undefined;
  /** Who is left out, by their ids. */
  out: ReadonlySet<string>;
  onChange: (out: ReadonlySet<string>) => void;
  disabled?: boolean;
  /** Whether somebody has tried to send it, so that it may say nobody is ticked. */
  tried: boolean;
}) {
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-1 font-semibold">{legend}</legend>
      {hint && <p className="text-base text-muted-foreground">{hint}</p>}
      {all.map(one => (
        <Tick
          key={idOf(one)}
          label={labelOf(one)}
          hint={hintOf?.(one)}
          checked={!out.has(idOf(one))}
          onChange={({ target }) => {
            const next = new Set(out);
            if (target.checked)
              next.delete(idOf(one));
            else
              next.add(idOf(one));
            onChange(next);
          }}
        />
      ))}
      {tried && all.every(one => out.has(idOf(one))) && <p className="font-semibold text-owed">Tick at least one pupil.</p>}
    </fieldset>
  );
}
