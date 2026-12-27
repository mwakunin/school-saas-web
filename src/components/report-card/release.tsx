import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { answer, unlessThere } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { counted } from "@/lib/counted";
import { oneByOne, type Refused } from "@/lib/one-by-one";
import { fullName } from "@/lib/register";
import { useCardsChanged } from "@/lib/report-cards";

import { FormCard } from "../form-card";
import { SaveProblem } from "../page-states";
import { TickList } from "../tick-list";
import { Alert } from "../ui/alert";
import { Button } from "../ui/button";
import type { Row } from "./card-list";

const TITLE = "Let the parents see them";
const UNSURE = "Some may be with the parents.";

/** Lets the parents see report cards, once and for all. */
export function Release({ rows, outdated, changed, onRefused, onClose }: {
  rows: Row[];
  /** Whose have to be made again first. */
  outdated: Row[];
  /** Whether something was changed since this was opened. A release is for good, so then the head looks again first. */
  changed: boolean;
  /** Whoever it was refused for so far, while it goes on and also when it stops half way. */
  onRefused: (refused: Refused<Row>[]) => void;
  onClose: () => void;
}) {
  const refresh = useCardsChanged();
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const [count, setCount] = useState(0);
  const [stopped, setStopped] = useState(false);
  const going = rows.filter(({ card }) => !kept.has(card.id));

  const release = useMutation({
    mutationFn: () => oneByOne(going, ({ card }) =>
      // Released from another computer meanwhile is as good.
      unlessThere(answer(api.POST("/report-cards/{id}/release", { params: { path: { id: card.id } } }))), (count, refused) => {
      setCount(count);
      onRefused(refused);
    }),
    onSuccess: onClose,
    onSettled: refresh,
  });

  const missing = (what: string, empty: (row: Row) => boolean) => {
    const names = going.filter(empty).map(({ pupil }) => fullName(pupil));
    return names.length > 0 && <p>{`${what}: ${names.length === rows.length && rows.length > 1 ? "nobody" : names.join(", ")}.`}</p>;
  };

  // For good, too: what is ready again by now may not say what it said.
  if (changed && !stopped && !release.isPending)
    setStopped(true);
  if (stopped) {
    return (
      <section aria-label={TITLE} className="max-w-xl space-y-4 border-2 border-primary p-5">
        <h2>{TITLE}</h2>
        <Alert variant="problem" role="alert">Something about these report cards changed while this was open. Go back, look again and choose afresh.</Alert>
        <SaveProblem error={release.error} unsure={UNSURE} />
        <Button variant="plain" onClick={onClose}>Go back</Button>
      </section>
    );
  }

  return (
    <FormCard
      title={TITLE}
      action={`Give the parents ${counted(going.length, "report card", "report cards")}`}
      doing={`${Math.min(count + 1, going.length)} of ${going.length}…`}
      pending={release.isPending}
      ready={going.length > 0}
      error={release.error}
      unsure={`${UNSURE} Press again for the rest.`}
      onSubmit={() => {
        setCount(0);
        onRefused([]);
        release.mutate();
      }}
      onCancel={onClose}
    >
      {tried => (
        <>
          <p>
            Parents who use their pages see the cards at once, and nobody can write on them any more. From then on a card
            prints with the code that shows it is genuine. This cannot be taken back.
          </p>
          <p>Only what has been saved is on a card, so ask the class teacher first whether they have finished.</p>
          {outdated.length > 0 && <p>{`Not until they are made again: ${outdated.map(({ pupil }) => fullName(pupil)).join(", ")}.`}</p>}
          {missing("No comment from the class teacher", ({ card }) => !card.classTeacherComment)}
          {missing("No comment from the head", ({ card }) => !card.headComment)}
          <TickList
            legend="Whose"
            all={rows}
            idOf={({ card }) => card.id}
            labelOf={({ pupil }) => fullName(pupil)}
            out={kept}
            onChange={setKept}
            disabled={release.isPending}
            tried={tried}
          />
        </>
      )}
    </FormCard>
  );
}
