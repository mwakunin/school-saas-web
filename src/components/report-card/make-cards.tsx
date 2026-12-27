import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { counted } from "@/lib/counted";
import { subjects } from "@/lib/curriculum";
import { assessmentsOf, type OnRoll, satIn } from "@/lib/marks";
import { oneByOne, type Refused } from "@/lib/one-by-one";
import { fullName } from "@/lib/register";
import { useCardsChanged } from "@/lib/report-cards";
import { finishedSince, resultsIn } from "@/lib/results";
import type { SchoolClass, Term } from "@/lib/school";

import { FormCard } from "../form-card";
import { SaveProblem, Waiting } from "../page-states";
import { Refusals } from "../refusals";
import { TextLink } from "../text-link";
import { Alert } from "../ui/alert";
import { Button } from "../ui/button";
import type { Row } from "./card-list";

/** A pupil, and the card to make again if there is one. */
type Todo = { pupil: OnRoll; card?: Row["card"] };

const UNSURE = "Some may be made.";

/** Turns the results into report cards, for whoever has none yet and whoever's has changed since. */
export function MakeCards({ term, of, without, outdated, held }: {
  term: Term;
  of: SchoolClass;
  without: OnRoll[];
  outdated: Row[];
  /** None can be made for now. What came of the last try stays to be read. */
  held: boolean;
}) {
  const changed = useCardsChanged();
  const results = useQuery(resultsIn(term.id, { streamId: of.id }));
  const assessments = useQuery(assessmentsOf(term.id, of.id));
  const all = useQuery(subjects);
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const [refused, setRefused] = useState<Refused<Todo>[]>([]);

  const make = useMutation({
    mutationFn: (all: Todo[]) => oneByOne(all, ({ pupil, card }) =>
      answer<unknown>(card
        ? api.POST("/report-cards/{id}/remake", { params: { path: { id: card.id } } })
        : api.POST("/report-cards/finalise", { body: { enrollmentId: pupil.enrollmentId, termId: term.id } })), (count, refused) => {
      setCount(count);
      setRefused(refused);
    }),
    onSuccess: () => setOpen(false),
    onSettled: changed,
  });

  const refusals = <Refusals of={refused} undone={["report card was not made", "report cards were not made"]} nameOf={({ pupil }) => fullName(pupil)} hrefOf={({ pupil }) => `/pupils/${pupil.studentId}/results`} />;

  if (held && !make.isPending) {
    return (
      <>
        {refusals}
        <SaveProblem error={make.error} unsure={UNSURE} />
      </>
    );
  }
  if (!results.data || !assessments.data || !all.data)
    return <Waiting query={!results.data ? results : !assessments.data ? assessments : all} />;

  const has = new Set(results.data.map(one => one.enrollmentId));
  const none = without.filter(pupil => !has.has(pupil.enrollmentId));
  const gone = outdated.filter(({ pupil }) => !has.has(pupil.enrollmentId));
  const first: Todo[] = without.filter(pupil => has.has(pupil.enrollmentId)).map(pupil => ({ pupil }));
  const again: Todo[] = outdated.filter(({ pupil }) => has.has(pupil.enrollmentId));
  const ready = [...first, ...again];
  const press = again.length === 0
    ? `Make ${counted(first.length, "report card", "report cards")}`
    : first.length === 0
      ? `Make ${counted(again.length, "report card", "report cards")} again`
      : `Make ${counted(first.length, "report card", "report cards")}, and ${again.length} again`;
  const results_ = <TextLink href={`/results?term=${term.id}&class=${of.id}`}>Results</TextLink>;

  if (results.data.length === 0) {
    return (
      <p>
        {"They are made from the results, which are not worked out yet for this class. That is done under "}
        {results_}
        .
      </p>
    );
  }

  const sat = satIn(of, assessments.data, all.data);
  const marking = sat.filter(one => !one.publishedAt).length;
  const since = finishedSince(results.data, sat).length;

  return (
    <>
      {refusals}
      {none.length > 0 && <p>{`No results, so no report card: ${none.map(fullName).join(", ")}.`}</p>}
      {gone.length > 0 && <p>{`No results any more, so nothing to make it from again: ${gone.map(({ pupil }) => fullName(pupil)).join(", ")}.`}</p>}
      {ready.length > 0 && (open
        ? (
            <FormCard
              title={`Report cards for ${of.name}`}
              action={press}
              doing={`Making ${Math.min(count + 1, ready.length)} of ${ready.length}…`}
              pending={make.isPending}
              error={make.error}
              unsure={`${UNSURE} Press again for the rest.`}
              onSubmit={() => {
                setCount(0);
                setRefused([]);
                make.mutate(ready);
              }}
              onCancel={() => setOpen(false)}
            >
              <p>
                A report card can be made again when a mark is put right, and comments and attendance can be written, until
                the parents have it.
                {" "}
                <strong>From then on it never changes.</strong>
              </p>
              {again.length > 0 && <p>What is written on the ones made already stays on them.</p>}
              {since > 0 && (
                <Alert variant="problem">
                  {`${counted(since, "assessment was", "assessments were")} finished after the results were worked out, so ${since === 1 ? "it is" : "they are"} not in them. Work them out again first, under `}
                  {results_}
                  .
                </Alert>
              )}
              {marking > 0 && (
                <Alert>
                  {`${counted(marking, "assessment is", "assessments are")} still being marked, and would not be on the report cards. See `}
                  {results_}
                  .
                </Alert>
              )}
            </FormCard>
          )
        : <Button onClick={() => setOpen(true)}>{press}</Button>)}
    </>
  );
}
