import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { RESULTS } from "@/lib/marks";
import { resultsIn, RULES } from "@/lib/results";
import type { SchoolClass, Term } from "@/lib/school";

import { Choice } from "../field";
import { FormCard } from "../form-card";

/** Turns a term's finished assessments into results and positions, for the whole school at once. */
export function WorkOut({ term, of, onDone, onCancel }: {
  term: Term;
  /** The class on the page. Its last results say which rule the school goes by. */
  of: SchoolClass;
  onDone: (pupils: number) => void;
  onCancel: () => void;
}) {
  const client = useQueryClient();
  const used = useQuery(resultsIn(term.id, { streamId: of.id })).data?.[0]?.levelReduction as keyof typeof RULES | undefined;
  const [picked, setRule] = useState<keyof typeof RULES | null>(null);
  const rule = picked ?? used ?? "mode_ties_low";
  const compute = useMutation({
    mutationFn: () => answer(api.POST("/term-results/compute", { body: { termId: term.id, levelReduction: rule } })),
    onSuccess: ({ enrolments }) => onDone(enrolments),
    onSettled: () => client.invalidateQueries({ queryKey: RESULTS }),
  });
  return (
    <FormCard
      title={`Work out the results of ${term.name}`}
      action="Work them out"
      doing="Working them out…"
      pending={compute.isPending}
      error={compute.error}
      unsure="You can press again: it works them out afresh each time."
      onSubmit={() => compute.mutate()}
      onCancel={onCancel}
    >
      <p>
        This is for the whole school, from the assessments whose marking is finished. Parents who use their pages see
        the results straight away. Report cards the parents have stay as they are. Others that would now say something
        else are to be made again.
      </p>
      <Choice label="A subject’s level, from its strands’ levels" value={rule} onChange={event => setRule(event.target.value as keyof typeof RULES)}>
        {Object.entries(RULES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </Choice>
    </FormCard>
  );
}
