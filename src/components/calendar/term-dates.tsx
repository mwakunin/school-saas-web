import type { TermDates } from "@/lib/calendar";

import { TextField } from "../field";

/** The first and last day of one term. */
export function TermDaysFields({ term, problem, onChange }: {
  term: TermDates;
  problem?: string | null | false;
  onChange: (term: TermDates) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 font-bold">{`Term ${term.number}`}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="First day" type="date" value={term.startsOn} onChange={e => onChange({ ...term, startsOn: e.target.value })} />
        <TextField label="Last day" type="date" value={term.endsOn} onChange={e => onChange({ ...term, endsOn: e.target.value })} aria-invalid={problem ? true : undefined} />
      </div>
      {problem && <p className="mt-1 font-semibold text-owed">{problem}</p>}
    </fieldset>
  );
}
