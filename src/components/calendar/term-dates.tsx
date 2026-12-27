import type { TermDates, TermProblem } from "@/lib/calendar";

import { TextField } from "../field";

/** The first and last day of one term. */
export function TermDaysFields({ term, problem, onChange }: {
  term: TermDates;
  problem?: TermProblem | null | false;
  onChange: (term: TermDates) => void;
}) {
  const under = (day: TermProblem["day"]) => problem && problem.day === day && problem.says;
  return (
    <fieldset>
      <legend className="mb-1 font-bold">{`Term ${term.number}`}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="First day" type="date" value={term.startsOn} onChange={e => onChange({ ...term, startsOn: e.target.value })} problem={under("startsOn")} />
        <TextField label="Last day" type="date" value={term.endsOn} onChange={e => onChange({ ...term, endsOn: e.target.value })} problem={under("endsOn")} />
      </div>
    </fieldset>
  );
}
