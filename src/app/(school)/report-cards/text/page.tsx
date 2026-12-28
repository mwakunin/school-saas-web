"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";

import { Choice, TextBox } from "@/components/field";
import { PageTitle, Problem, Waiting } from "@/components/page-states";
import { NoTerms, TermChoice, useTerm } from "@/components/term-choice";
import { TextLink } from "@/components/text-link";
import { Dear, Preview } from "@/components/texts/preview";
import { Button } from "@/components/ui/button";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { toFirstProblem } from "@/lib/first-problem";
import { useIsOffice } from "@/lib/me";
import { useOneAct } from "@/lib/one-act";
import { cardWords, problemWith, type ResultsNotice, SKIPPED_CARDS, type TextsResult } from "@/lib/reminders";
import { classesIn, type SchoolShape, type Term } from "@/lib/school";

export default function TextCards() {
  const { shape, terms, term, choose } = useTerm();
  const office = useIsOffice();
  return (
    <>
      <div className="space-y-1">
        <p><TextLink href="/report-cards">Report cards</TextLink></p>
        <PageTitle>Tell the parents</PageTitle>
        <p className="max-w-prose text-muted-foreground">
          One text for each pupil whose report card their parents can see, to the parent who is their main contact. You see it before anything is sent.
        </p>
        {office && <p><TextLink href="/reminders/sent">Past texts</TextLink></p>}
      </div>
      {!shape.data
        ? <Waiting query={shape} />
        : term ? <Compose key={term.id} shape={shape.data} terms={terms} term={term} choose={choose} /> : <NoTerms />}
    </>
  );
}

/** What was asked for, and who would get it. */
interface Looked {
  request: ResultsNotice;
  result: TextsResult;
}

const GRADE = "grade:";

function Compose({ shape, terms, term, choose }: { shape: SchoolShape; terms: Term[]; term: Term; choose: (id: string) => void }) {
  const router = useRouter();
  const send = useOneAct({
    name: `report-card-texts-${term.id}`,
    send: (key, { request }: Looked) => answer(api.POST("/sms/results-notice", {
      params: { header: { "idempotency-key": key } },
      body: { ...request, dryRun: false },
    })),
    // As for fee reminders: nobody is pulled away from another page, and coming back tells them.
    onDone: (sent, here) => here && router.push(`/reminders/${sent.batchId}`),
  });

  const asked = send.sent?.request;
  const chosen = useSearchParams().get("class") ?? "";
  const classes = classesIn(shape, term.academicYearId);
  const grades = shape.grades.filter(grade => classes.some(one => one.gradeLevelId === grade.id));
  const [who, setWho] = useState(asked
    ? asked.gradeLevelId ? `${GRADE}${asked.gradeLevelId}` : asked.streamId ?? ""
    : classes.some(one => one.id === chosen) ? chosen : "");
  const [words, setWords] = useState(() => asked?.message ?? cardWords(term.name, window.location.host));
  const [checked, setChecked] = useState(false);
  const problem = problemWith(words);

  const preview = useMutation({
    mutationFn: async (request: ResultsNotice): Promise<Looked> => ({
      request,
      result: await answer(api.POST("/sms/results-notice", { body: { ...request, dryRun: true } })),
    }),
  });
  const looked = send.sent ?? preview.data;

  const look = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setChecked(true);
    if (problem)
      toFirstProblem(event.currentTarget);
    else if (!preview.isPending)
      preview.mutate({ termId: term.id, message: words.trim(), ...(who.startsWith(GRADE) ? { gradeLevelId: who.slice(GRADE.length) } : who ? { streamId: who } : {}) });
  };

  return (
    <>
      <form onSubmit={look} noValidate className="max-w-xl">
        {/* While a send is in doubt, what it was must not change. */}
        <fieldset disabled={send.isPending || send.inDoubt} className="space-y-4">
          <legend className="sr-only">Text</legend>
          <TermChoice terms={terms} term={term} choose={choose} />
          <Choice
            label="Whose parents"
            value={who}
            onChange={(event) => {
              setWho(event.target.value);
              preview.reset();
            }}
          >
            <option value="">The whole school</option>
            <optgroup label="A grade">
              {grades.map(grade => <option key={grade.id} value={`${GRADE}${grade.id}`}>{`All of ${grade.name}`}</option>)}
            </optgroup>
            <optgroup label="A class">
              {classes.map(one => <option key={one.id} value={one.id}>{one.name}</option>)}
            </optgroup>
          </Choice>
          <TextBox
            label="The text"
            hint="{name} and {school} are filled in for each family."
            rows={4}
            value={words}
            onChange={(event) => {
              setWords(event.target.value);
              preview.reset();
            }}
            problem={checked && problem}
          />
          <Dear words={words} />
          <Problem error={preview.error} />
          {!looked && <Button type="submit" busy={preview.isPending && "Checking…"}>See who would get it</Button>}
        </fieldset>
      </form>
      {looked && <Preview result={looked.result} reasons={SKIPPED_CARDS} send={send} onSend={() => send.press(looked)} />}
    </>
  );
}
