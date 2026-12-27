"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useState } from "react";

import { Field, FIELD, TextField } from "@/components/field";
import { PageTitle, Problem, Waiting } from "@/components/page-states";
import { TextLink } from "@/components/text-link";
import { Dear, Preview } from "@/components/texts/preview";
import { Button } from "@/components/ui/button";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { toFirstProblem } from "@/lib/first-problem";
import { centsTyped, shillings } from "@/lib/money";
import { useOneAct } from "@/lib/one-act";
import { classBalances } from "@/lib/queries";
import { problemWith, type ReminderRequest, SKIPPED, type TextsResult, USUAL_WORDS } from "@/lib/reminders";

/** What was asked for, and who would get it. */
interface Looked {
  request: ReminderRequest;
  result: TextsResult;
}

export default function Reminders() {
  return (
    <Suspense>
      <Compose />
    </Suspense>
  );
}

function Compose() {
  const router = useRouter();
  const classes = useQuery(classBalances);

  const send = useOneAct({
    name: "reminders",
    send: (key, { request }: Looked) => answer(api.POST("/sms/fee-reminders", {
      params: { header: { "idempotency-key": key } },
      body: { ...request, dryRun: false },
    })),
    // Nobody is pulled away from another page. Coming back here, they can send
    // it again, which sends nothing and opens the texts that went.
    onDone: (sent, here) => here && router.push(`/reminders/${sent.batchId}`),
  });

  // As this page starts out, unless it was left before anybody knew whether the texts had gone.
  const asked = send.sent?.request;
  const chosen = useSearchParams().get("class") ?? "";
  const [who, setWho] = useState(asked ? asked.gradeLevelId ? `grade:${asked.gradeLevelId}` : asked.streamId ?? "" : chosen);
  const [least, setLeast] = useState(asked?.minBalanceCents === undefined ? "100" : shillings(asked.minBalanceCents));
  const [words, setWords] = useState(asked?.message ?? USUAL_WORDS);
  const [checked, setChecked] = useState(false);

  const leastCents = centsTyped(least);
  const leastProblem = leastCents === null ? "Type whole shillings, such as 500." : null;
  const wordsProblem = problemWith(words);

  const preview = useMutation({
    mutationFn: async (request: ReminderRequest): Promise<Looked> => ({
      request,
      result: await answer(api.POST("/sms/fee-reminders", { body: { ...request, dryRun: true } })),
    }),
  });

  const looked = send.sent ?? preview.data;

  /** A preview says what would be sent, so changing anything means looking again. */
  const changing = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    preview.reset();
  };

  const look = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setChecked(true);
    if (leastProblem || wordsProblem) {
      toFirstProblem(event.currentTarget);
      return;
    }
    if (preview.isPending)
      return;
    const [kind, id] = who.split(":");
    preview.mutate({
      ...(kind === "grade" ? { gradeLevelId: id } : who ? { streamId: who } : {}),
      minBalanceCents: leastCents!,
      message: words.trim(),
    });
  };

  if (!classes.data) {
    return (
      <>
        <PageTitle>Fee reminders</PageTitle>
        <Waiting query={classes} />
      </>
    );
  }

  const grades = new Map(classes.data.classes.map(c => [c.gradeLevelId, c.gradeLevelName]));

  return (
    <>
      <div className="space-y-1">
        <PageTitle>Fee reminders</PageTitle>
        <p className="text-muted-foreground">One text for each pupil who owes, to the parent who is their main contact. You see it before anything is sent.</p>
        <p><TextLink href="/reminders/sent">Past texts</TextLink></p>
      </div>

      <form onSubmit={look} noValidate className="max-w-xl">
        {/* While a send is in doubt, what it was must not change. */}
        <fieldset disabled={send.isPending || send.inDoubt} className="space-y-4">
          <legend className="sr-only">Reminder</legend>
          <Field label="Who to remind">
            {props => (
              <select {...props} className={FIELD} value={who} onChange={e => changing(setWho)(e.target.value)}>
                <option value="">The whole school</option>
                <optgroup label="A grade">
                  {[...grades].map(([id, name]) => <option key={id} value={`grade:${id}`}>{`All of ${name}`}</option>)}
                </optgroup>
                <optgroup label="A class">
                  {classes.data.classes.map(c => (
                    <option key={c.streamId} value={c.streamId}>{`${c.gradeLevelName} ${c.streamName}`}</option>
                  ))}
                </optgroup>
              </select>
            )}
          </Field>
          <TextField
            label="Only those who owe at least, in shillings"
            inputMode="numeric"
            autoComplete="off"
            value={least}
            onChange={e => changing(setLeast)(e.target.value)}
            problem={checked ? leastProblem : null}
          />
          <Field
            label="The text"
            hint="{name}, {amount}, {ref} and {school} are filled in for each family. {ref} is the admission number, which is what they type into M-Pesa."
            problem={checked ? wordsProblem : null}
          >
            {props => <textarea {...props} rows={4} className={FIELD} value={words} onChange={e => changing(setWords)(e.target.value)} />}
          </Field>
          <Dear words={words} />
          <Problem error={preview.error} />
          {!looked && <Button type="submit" busy={preview.isPending && "Checking…"}>See who would get it</Button>}
        </fieldset>
      </form>

      {looked && <Preview result={looked.result} reasons={SKIPPED} send={send} onSend={() => send.press(looked)} />}
    </>
  );
}
