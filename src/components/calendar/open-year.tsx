"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { openYear, type TermDates, termProblems, yearsOn } from "@/lib/calendar";
import { counted } from "@/lib/counted";
import { SCHOOL, type SchoolClass, type Term } from "@/lib/school";
import { type Member, teachersAmong } from "@/lib/staff";

import { Tick } from "../field";
import { FormCard } from "../form-card";
import { TermDaysFields } from "./term-dates";

/** Sets the next year up from the last one, while the last one is still running. */
export function OpenYear({ year, terms: last, classes, staff, onDone, onCancel }: {
  year: number;
  /** The last year's. */
  terms: Term[];
  classes: SchoolClass[];
  staff: Member[];
  onDone: (opened: { id: string; kept: string[] }) => void;
  onCancel: () => void;
}) {
  const client = useQueryClient();
  const [terms, setTerms] = useState<TermDates[]>(() => [1, 2, 3].map((number) => {
    const before = last.find(term => term.number === number);
    return {
      number,
      startsOn: before ? yearsOn(before.startsOn, year - before.year) : "",
      endsOn: before ? yearsOn(before.endsOn, year - before.year) : "",
    };
  }));
  const [copying, setCopying] = useState(classes.length > 0);

  const open = useMutation({
    mutationFn: () => {
      const here = new Set(teachersAmong(staff).map(teacher => teacher.id));
      return openYear({
        year,
        terms,
        // Somebody who has left cannot be given a class.
        classes: copying ? classes.map(one => ({ ...one, classTeacherId: one.classTeacherId && here.has(one.classTeacherId) ? one.classTeacherId : null })) : [],
      });
    },
    onSuccess: async (opened) => {
      await client.invalidateQueries({ queryKey: SCHOOL });
      onDone(opened);
    },
    onError: () => client.invalidateQueries({ queryKey: SCHOOL }),
  });

  const problems = termProblems(terms);
  const change = (changed: TermDates) => setTerms(terms.map(term => term.number === changed.number ? changed : term));

  return (
    <FormCard
      title={`Set up ${year}`}
      action={`Set up ${year}`}
      doing="Setting it up…"
      pending={open.isPending}
      ready={problems.size === 0}
      error={open.error}
      onSubmit={() => open.mutate()}
      onCancel={onCancel}
    >
      {tried => (
        <>
          <p>
            The school stays in its present term until you move it. Check the days against the ones the Ministry of
            Education has published.
          </p>
          {terms.map(term => <TermDaysFields key={term.number} term={term} problem={tried && problems.get(term.number)} onChange={change} />)}
          {classes.length > 0 && (
            <Tick
              label={`Make the same ${counted(classes.length, "class", "classes")} as in ${year - 1}`}
              hint="With the same names and class teachers. No pupils are moved."
              checked={copying}
              onChange={e => setCopying(e.target.checked)}
            />
          )}
        </>
      )}
    </FormCard>
  );
}
