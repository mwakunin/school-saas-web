import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useEffect, useRef, useState } from "react";

import { type Bill, CORRECTING, termName } from "@/lib/account";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { extrasOf, feesFor } from "@/lib/fees";
import { toFirstProblem } from "@/lib/first-problem";
import { centsTyped, kes, shillings } from "@/lib/money";
import { MONEY } from "@/lib/queries";
import { schoolShape } from "@/lib/school";

import { Choice, TextField } from "../field";
import { SaveProblem } from "../page-states";
import { Button } from "../ui/button";

/** One more line on a bill: something the family takes, or something taken off it. */
export function ChangeBill({ bill, gradeName, onDone }: { bill: Bill; gradeName: string | null; onDone: () => void }) {
  const client = useQueryClient();
  const heading = useRef<HTMLHeadingElement>(null);
  const extras = useExtras(bill, gradeName);
  const [takeOff, setTakeOff] = useState(false);
  const [words, setWords] = useState("");
  const [amount, setAmount] = useState("");
  const [checked, setChecked] = useState(false);

  useEffect(() => heading.current?.focus(), []);

  const add = useMutation({
    mutationKey: CORRECTING,
    mutationFn: (line: { description: string; amountCents: number }) =>
      answer(api.POST("/invoices/{id}/lines", { params: { path: { id: bill.id } }, body: line })),
    onSuccess: onDone,
    // Whatever came back, the lines above this form say what is on the bill now.
    onSettled: () => client.invalidateQueries({ queryKey: MONEY }),
  });

  const cents = centsTyped(amount);
  const wordsProblem = words.trim() ? null : "Write what it is, as the parent will read it.";
  const amountProblem = !cents
    ? "Type whole shillings, such as 5,000."
    : takeOff && cents > bill.totalCents ? `The whole bill is ${kes(bill.totalCents)}.` : null;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setChecked(true);
    if (wordsProblem || amountProblem)
      toFirstProblem(event.currentTarget);
    else if (!add.isPending)
      add.mutate({ description: words.trim(), amountCents: takeOff ? -cents! : cents! });
  };

  return (
    <form onSubmit={submit} noValidate className="max-w-xl space-y-4 border-2 border-primary p-4">
      <h3 ref={heading} tabIndex={-1} className="font-bold">{`Change the bill for ${termName(bill)}`}</h3>
      {extras.length > 0 && (
        <div className="space-y-2">
          <p>Optional fees for this grade:</p>
          <div className="flex flex-wrap gap-2">
            {extras.map(fee => (
              <Button
                key={fee.id}
                variant="plain"
                onClick={() => {
                  setTakeOff(false);
                  setWords(fee.name);
                  setAmount(shillings(fee.amountCents));
                }}
              >
                {`${fee.name}, ${kes(fee.amountCents)}`}
              </Button>
            ))}
          </div>
        </div>
      )}
      <Choice label="What to do" value={takeOff ? "off" : "on"} onChange={event => setTakeOff(event.target.value === "off")}>
        <option value="on">Add a charge</option>
        <option value="off">Take off a bursary, a discount or a correction</option>
      </Choice>
      <TextField label="What it is for" autoComplete="off" maxLength={200} value={words} onChange={e => setWords(e.target.value)} problem={checked && wordsProblem} />
      <TextField label="Amount in shillings" inputMode="numeric" autoComplete="off" value={amount} onChange={e => setAmount(e.target.value)} problem={checked && amountProblem} />
      <SaveProblem error={add.error} unsure="Look at the lines of the bill first. If it is there, it was done." />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" busy={add.isPending && "Saving…"}>
          {takeOff ? "Take it off the bill" : "Add it to the bill"}
        </Button>
        <Button variant="plain" onClick={onDone} disabled={add.isPending}>Cancel</Button>
      </div>
    </form>
  );
}

/** What families of this grade can take for this term. An offer only, so the form works without it. */
function useExtras(bill: Bill, gradeName: string | null) {
  const shape = useQuery(schoolShape);
  const term = shape.data?.terms.find(one => one.year === bill.year && one.number === bill.termNumber);
  const grade = shape.data?.grades.find(one => one.name === gradeName);
  const fees = useQuery({ ...feesFor(term?.id ?? ""), enabled: Boolean(term) });
  const all = fees.data?.filter(sheet => sheet.gradeLevelId === grade?.id).flatMap(extrasOf) ?? [];
  // Day pupils and boarders usually share a bus at one price.
  return [...new Map(all.map(fee => [`${fee.name} ${fee.amountCents}`, fee])).values()];
}
