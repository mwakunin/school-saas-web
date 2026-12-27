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
import { Waiting } from "../page-states";
import { Refusals } from "../refusals";
import { TextLink } from "../text-link";
import { Alert } from "../ui/alert";
import { Button } from "../ui/button";

/** Turns the results of whoever has no card yet into one, which then stays as it is. */
export function MakeCards({ term, of, without }: { term: Term; of: SchoolClass; without: OnRoll[] }) {
  const changed = useCardsChanged();
  const results = useQuery(resultsIn(term.id, { streamId: of.id }));
  const assessments = useQuery(assessmentsOf(term.id, of.id));
  const all = useQuery(subjects);
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const [refused, setRefused] = useState<Refused<OnRoll>[]>([]);

  const make = useMutation({
    mutationFn: (pupils: OnRoll[]) => oneByOne(pupils, ({ enrollmentId }) =>
      answer(api.POST("/report-cards/finalise", { body: { enrollmentId, termId: term.id } })), (count, refused) => {
      setCount(count);
      setRefused(refused);
    }),
    onSuccess: () => setOpen(false),
    onSettled: changed,
  });

  if (!results.data || !assessments.data || !all.data)
    return <Waiting query={!results.data ? results : !assessments.data ? assessments : all} />;

  const has = new Set(results.data.map(one => one.enrollmentId));
  const ready = without.filter(pupil => has.has(pupil.enrollmentId));
  const none = without.filter(pupil => !has.has(pupil.enrollmentId));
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
      <Refusals of={refused} undone={["report card was not made", "report cards were not made"]} nameOf={fullName} hrefOf={pupil => `/pupils/${pupil.studentId}/results`} />
      {none.length > 0 && <p>{`No results, so no report card: ${none.map(fullName).join(", ")}.`}</p>}
      {ready.length > 0 && (open
        ? (
            <FormCard
              title={`Report cards for ${of.name}`}
              action={`Make ${counted(ready.length, "report card", "report cards")}`}
              doing={`Making ${Math.min(count + 1, ready.length)} of ${ready.length}…`}
              pending={make.isPending}
              error={make.error}
              unsure="Some may be made. Press again for the rest."
              onSubmit={() => {
                setCount(0);
                setRefused([]);
                make.mutate(ready);
              }}
              onCancel={() => setOpen(false)}
            >
              <p>
                <strong>The results on a report card never change once it is made</strong>
                , not even when a mark is put right later. Comments and attendance can be written until the parents have it.
              </p>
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
        : <Button onClick={() => setOpen(true)}>{`Make ${counted(ready.length, "report card", "report cards")}`}</Button>)}
    </>
  );
}
