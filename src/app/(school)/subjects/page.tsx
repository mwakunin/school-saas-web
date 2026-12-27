"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { Choice } from "@/components/field";
import { FormCard } from "@/components/form-card";
import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { SubjectForm } from "@/components/subject/subject-form";
import { TextLink } from "@/components/text-link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { counted } from "@/lib/counted";
import { after, subjects, useSubjectsChanged } from "@/lib/curriculum";
import { useIsHead } from "@/lib/me";
import { type Grade, schoolShape } from "@/lib/school";

export default function Subjects() {
  const head = useIsHead();
  const list = useQuery(subjects);
  const shape = useQuery(schoolShape);
  const changed = useSubjectsChanged();
  const [open, setOpen] = useState<"add" | "usual" | null>(null);
  const [added, setAdded] = useState<number | null>(null);
  const add = useMutation({
    mutationFn: ({ gradeLevelId, code, ...rest }: Parameters<Parameters<typeof SubjectForm>[0]["onSubmit"]>[0]) =>
      answer(api.POST("/learning-areas", { body: { ...rest, code: code ?? undefined, gradeLevelId: gradeLevelId ?? undefined } })),
    onSuccess: () => setOpen(null),
    onSettled: changed,
  });

  if (!list.data || !shape.data) {
    return (
      <>
        <PageTitle>Subjects</PageTitle>
        <Waiting query={list.data ? shape : list} />
      </>
    );
  }

  const gradeName = new Map(shape.data.grades.map(grade => [grade.id, grade.name]));
  const show = (what: typeof open) => {
    add.reset();
    setAdded(null);
    setOpen(what);
  };

  return (
    <>
      <Stale query={list} />
      <div className="space-y-1">
        <PageTitle>Subjects</PageTitle>
        <p className="max-w-prose text-muted-foreground">The learning areas you teach, in the order the report card has them. Open one for its strands.</p>
      </div>
      {added !== null && <Alert variant="done" role="status">{added === 0 ? "You had all of them already." : `${counted(added, "subject", "subjects")} added. Yours are as you left them.`}</Alert>}
      {list.data.length === 0
        ? <p>No subjects yet.</p>
        : (
            <ol className="max-w-3xl divide-y divide-border border-y border-border">
              {list.data.map(subject => (
                <li key={subject.id} className="flex flex-wrap items-baseline justify-between gap-x-6 py-3">
                  <TextLink href={`/subjects/${subject.id}`}>{subject.name}</TextLink>
                  <span className="text-muted-foreground">
                    {[subject.gradeLevelId && `${gradeName.get(subject.gradeLevelId) ?? "One grade"} only`, !subject.isCore && "Only some pupils"].filter(Boolean).join(". ")}
                  </span>
                </li>
              ))}
            </ol>
          )}

      {head && open === "add" && (
        <SubjectForm
          title="Add a subject"
          action="Add the subject"
          start={{ name: "", code: null, gradeLevelId: null, isCore: true, sequence: after(list.data) }}
          grades={shape.data.grades}
          pending={add.isPending}
          error={add.error}
          onSubmit={typed => add.mutate(typed)}
          onCancel={() => show(null)}
        />
      )}
      {head && open === "usual" && (
        <Usual
          grades={shape.data.grades}
          onDone={(count) => {
            setOpen(null);
            setAdded(count);
          }}
          onCancel={() => show(null)}
        />
      )}
      {head && !open && (
        <div className="flex flex-wrap gap-3">
          <Button variant={list.data.length === 0 ? "plain" : "main"} onClick={() => show("add")}>Add a subject</Button>
          <Button variant={list.data.length === 0 ? "main" : "plain"} onClick={() => show("usual")}>Add the usual subjects</Button>
        </div>
      )}
    </>
  );
}

/** Starts a school off with the curriculum's learning areas, so that nobody has to type them. */
function Usual({ grades, onDone, onCancel }: { grades: Grade[]; onDone: (added: number) => void; onCancel: () => void }) {
  const changed = useSubjectsChanged();
  const phases = new Set(grades.map(grade => grade.phase));
  const [phase, setPhase] = useState<"" | "primary" | "junior">(phases.size === 1 ? [...phases][0] as "primary" | "junior" : "");
  const seed = useMutation({
    mutationFn: () => answer(api.POST("/curriculum/seed", { body: { phase: phase || undefined } })),
    onSuccess: ({ learningAreasCreated }) => onDone(learningAreasCreated),
    onSettled: changed,
  });
  return (
    <FormCard title="Add the usual subjects" action="Add them" doing="Adding…" pending={seed.isPending} error={seed.error} onSubmit={() => seed.mutate()} onCancel={onCancel}>
      <p>The learning areas of the CBE curriculum. One you have already is left as it is. The strands under them are only examples: put the wording of the curriculum designs in their place before you give levels for them.</p>
      <Choice label="For" value={phase} onChange={e => setPhase(e.target.value as typeof phase)}>
        <option value="">Primary and junior school</option>
        <option value="primary">Primary, Grade 1 to 6</option>
        <option value="junior">Junior school, Grade 7 to 9</option>
      </Choice>
    </FormCard>
  );
}
