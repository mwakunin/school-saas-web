"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";

import { TextField } from "@/components/field";
import { PageTitle, Problem, SaveProblem, Waiting } from "@/components/page-states";
import { NoTerms, TermChoice, useTerm } from "@/components/term-choice";
import { TextLink } from "@/components/text-link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import type { paths } from "@/lib/api/schema";
import { counted } from "@/lib/counted";
import { today } from "@/lib/dates";
import { toFirstProblem } from "@/lib/first-problem";
import { kes } from "@/lib/money";
import { MONEY } from "@/lib/queries";
import type { Term } from "@/lib/school";

type Generate = paths["/invoices/generate"]["post"];
type Request = Omit<Generate["requestBody"]["content"]["application/json"], "dryRun">;
type Result = Generate["responses"][200]["content"]["application/json"];

const generate = (request: Request, dryRun: boolean) =>
  answer(api.POST("/invoices/generate", { body: { ...request, dryRun } }));

export default function RaiseBills() {
  const { shape, terms, term, choose } = useTerm();

  if (!shape.data) {
    return (
      <>
        <PageTitle>Raise bills</PageTitle>
        <Waiting query={shape} />
      </>
    );
  }

  return (
    <>
      <div className="space-y-1">
        <PageTitle>Raise bills</PageTitle>
        <p className="max-w-prose text-muted-foreground">
          One bill for each pupil in a class, from the fees of their grade. A pupil who has a bill for the term is left
          alone, so you can come back and bill those who joined late.
        </p>
      </div>
      {term
        ? <Raise key={term.id} term={term} terms={terms} choose={choose} />
        : <NoTerms />}
    </>
  );
}

function Raise({ term, terms, choose }: { term: Term; terms: Term[]; choose: (id: string) => void }) {
  const client = useQueryClient();
  const [issuedOn, setIssuedOn] = useState(today);
  const [dueOn, setDueOn] = useState("");
  const [checked, setChecked] = useState(false);

  const look = useMutation({ mutationFn: async (request: Request) => ({ request, result: await generate(request, true) }) });
  const raise = useMutation({
    mutationFn: (request: Request) => generate(request, false),
    onSettled: () => client.invalidateQueries({ queryKey: MONEY }),
  });

  /** What was looked at is for these choices, so another choice means looking again. */
  const changing = (set: (value: string) => void) => (value: string) => {
    set(value);
    look.reset();
    raise.reset();
  };

  const issuedProblem = issuedOn ? null : "Choose the date to print on the bills.";
  const dueProblem = dueOn && dueOn < issuedOn ? "Choose a day on or after the date of the bills." : null;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setChecked(true);
    if (issuedProblem || dueProblem)
      toFirstProblem(event.currentTarget);
    else if (!look.isPending)
      look.mutate({ termId: term.id, issuedOn, dueOn: dueOn || undefined });
  };

  if (raise.data) {
    return (
      <div className="space-y-4">
        <Alert variant="done" role="status">
          {raise.data.created === 0
            ? `Nobody was left to bill for ${term.name}.`
            : `${counted(raise.data.created, "bill", "bills")} raised for ${term.name}, ${kes(raise.data.totalBilledCents)} in all.`}
        </Alert>
        <NotBilled result={raise.data} term={term} />
        <p><TextLink href="/">See the balances</TextLink></p>
      </div>
    );
  }

  return (
    <>
      <form onSubmit={submit} noValidate className="max-w-xl">
        <fieldset disabled={raise.isPending} className="space-y-4">
          <legend className="sr-only">Bills</legend>
          <TermChoice terms={terms} term={term} choose={choose} />
          <TextField label="Date on the bills" type="date" className="max-w-60" value={issuedOn} onChange={e => changing(setIssuedOn)(e.target.value)} problem={checked && issuedProblem} />
          <TextField
            label="To be paid by"
            hint="Leave it empty if there is no last day."
            type="date"
            className="max-w-60"
            value={dueOn}
            onChange={e => changing(setDueOn)(e.target.value)}
            problem={checked && dueProblem}
          />
          <Problem error={look.error} />
          {!look.data && <Button type="submit" busy={look.isPending && "Checking…"}>See who would be billed</Button>}
        </fieldset>
      </form>

      {look.data && (
        <section aria-label="What would be billed" className="max-w-xl space-y-4 border-2 border-primary p-5">
          <div role="status">
            <h2>
              {look.data.result.created === 0
                ? "Nobody is left to bill"
                : `${counted(look.data.result.created, "bill", "bills")}, ${kes(look.data.result.totalBilledCents)} in all`}
            </h2>
          </div>
          {look.data.result.skippedExisting > 0 && (
            <p>{`${counted(look.data.result.skippedExisting, "pupil has", "pupils have")} a bill for ${term.name} already.`}</p>
          )}
          <NotBilled result={look.data.result} term={term} />
          <SaveProblem error={raise.error} unsure="You can press again: nobody is billed twice for a term." />
          {look.data.result.created > 0 && (
            <Button onClick={() => raise.mutate(look.data.request)} busy={raise.isPending && "Raising them…"}>
              {`Raise ${counted(look.data.result.created, "bill", "bills")}`}
            </Button>
          )}
        </section>
      )}
    </>
  );
}

const WHY = {
  no_open_enrollment: { said: "in no class", doing: "Put them in one, then come back." },
  no_fee_structure: { said: "in a grade with no fees for this term", doing: "Set the fees, then come back." },
};

/** Pupils a run leaves out, which nobody would hear of until a parent says they never had a bill. */
function NotBilled({ result, term }: { result: Result; term: Term }) {
  return (Object.keys(WHY) as (keyof typeof WHY)[]).map((reason) => {
    const pupils = result.unbillable.filter(pupil => pupil.reason === reason);
    return pupils.length > 0 && (
      <details key={reason}>
        <summary className="min-h-6 font-semibold text-owed">
          {`${counted(pupils.length, "pupil is", "pupils are")} ${WHY[reason].said}, and cannot be billed`}
        </summary>
        <p>
          {`${WHY[reason].doing} `}
          {reason === "no_fee_structure" && <TextLink href={`/fees?term=${term.id}`}>See the fees</TextLink>}
        </p>
        <ul className="mt-1">
          {pupils.map(pupil => (
            <li key={pupil.studentId}>
              <TextLink href={`/pupils/${pupil.studentId}`}>{pupil.name}</TextLink>
              {` ${pupil.admissionNumber}`}
            </li>
          ))}
        </ul>
      </details>
    );
  });
}
