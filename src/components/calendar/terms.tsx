"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { type TermDates, termProblems } from "@/lib/calendar";
import { onDay } from "@/lib/dates";
import { SCHOOL, type Term, type Year } from "@/lib/school";

import { FormCard } from "../form-card";
import { LinkButton } from "../text-link";
import { Badge } from "../ui/badge";
import { TermDaysFields } from "./term-dates";

type Open = { term: number; to: "dates" | "move" } | null;

export function Terms({ year, terms }: { year: Year; terms: Term[] }) {
  const client = useQueryClient();
  const [open, setOpen] = useState<Open>(null);
  const settled = {
    onSuccess: () => setOpen(null),
    onSettled: () => client.invalidateQueries({ queryKey: SCHOOL }),
  };

  const save = useMutation({
    mutationFn: ({ number, startsOn, endsOn }: TermDates) => {
      const term = terms.find(one => one.number === number);
      return term
        ? answer(api.PATCH("/terms/{id}", { params: { path: { id: term.id } }, body: { startsOn, endsOn } }))
        : answer(api.POST("/terms", { body: { academicYearId: year.id, number, startsOn, endsOn } }));
    },
    ...settled,
  });
  const move = useMutation({
    // The API makes its year the current one with it.
    mutationFn: ({ id }: Term) => answer(api.PATCH("/terms/{id}", { params: { path: { id } }, body: { isCurrent: true } })),
    // What is owed is by the current year's classes, and marks are for its terms.
    onSuccess: () => setOpen(null),
    onSettled: () => client.invalidateQueries(),
  });

  const show = (next: Open) => {
    save.reset();
    move.reset();
    setOpen(next);
  };

  return (
    <section aria-labelledby="terms" className="space-y-3">
      <h2 id="terms">Terms</h2>
      <ul className="max-w-2xl divide-y divide-border border-y border-border">
        {[1, 2, 3].map((number) => {
          const term = terms.find(one => one.number === number);
          if (open?.term === number) {
            return (
              <li key={number} className="py-3">
                {open.to === "move" && term
                  ? (
                      <FormCard
                        title={`Move the school to ${term.name}`}
                        action={`Move to ${term.name}`}
                        doing="Moving…"
                        pending={move.isPending}
                        error={move.error}
                        onSubmit={() => move.mutate(term)}
                        onCancel={() => show(null)}
                      >
                        <p>
                          {`Pages will open on ${term.name}`}
                          {year.isCurrent ? "." : `, and on the classes of ${year.year}.`}
                          {" Nothing that was recorded changes, and you can move back."}
                        </p>
                      </FormCard>
                    )
                  : (
                      <DatesForm
                        term={term ?? { number, startsOn: "", endsOn: "" }}
                        others={terms}
                        pending={save.isPending}
                        error={save.error}
                        onSubmit={dates => save.mutate(dates)}
                        onCancel={() => show(null)}
                      />
                    )}
              </li>
            );
          }
          return (
            <li key={number} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3">
              <span className="flex flex-wrap items-baseline gap-x-3">
                <span className="font-semibold">{`Term ${number}`}</span>
                {term ? `${onDay(term.startsOn)} to ${onDay(term.endsOn)}` : <span className="text-muted-foreground">Not set up</span>}
                {term?.isCurrent && <Badge variant="done">Now</Badge>}
              </span>
              <span className="flex flex-wrap gap-x-5">
                {term && !term.isCurrent && (
                  <LinkButton onClick={() => show({ term: number, to: "move" })}>
                    Move to this term
                    <span className="sr-only">{`, ${term.name}`}</span>
                  </LinkButton>
                )}
                <LinkButton onClick={() => show({ term: number, to: "dates" })}>
                  {term ? "Change the days" : "Set the days"}
                  <span className="sr-only">{` of term ${number}`}</span>
                </LinkButton>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function DatesForm({ term, others, pending, error, onSubmit, onCancel }: {
  term: TermDates;
  others: TermDates[];
  pending: boolean;
  error: unknown;
  onSubmit: (dates: TermDates) => void;
  onCancel: () => void;
}) {
  const [dates, setDates] = useState<TermDates>({ number: term.number, startsOn: term.startsOn, endsOn: term.endsOn });
  const year = [...others.filter(one => one.number !== term.number), dates].toSorted((a, b) => a.number - b.number);
  const problems = termProblems(year);
  const next = year.find(one => one.number > term.number);
  const inNext = next && problems.get(next.number);
  // Moving one term into the next is as wrong as moving it into the last, and it is the last day that does it.
  const problem = problems.get(term.number) ?? (inNext && { ...inNext, day: "endsOn" as const });

  return (
    <FormCard
      title={`The days of term ${term.number}`}
      action="Save"
      pending={pending}
      ready={!problem}
      error={error}
      onSubmit={() => onSubmit(dates)}
      onCancel={onCancel}
    >
      {tried => <TermDaysFields term={dates} problem={tried && problem} onChange={setDates} />}
    </FormCard>
  );
}
