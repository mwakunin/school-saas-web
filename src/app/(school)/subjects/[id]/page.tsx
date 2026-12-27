"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";

import { FormCard } from "@/components/form-card";
import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { Strands } from "@/components/subject/strands";
import { SubjectForm } from "@/components/subject/subject-form";
import { LinkButton, TextLink } from "@/components/text-link";
import { Alert } from "@/components/ui/alert";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { type Strand, subjectOf, useSubjectsChanged } from "@/lib/curriculum";
import { useIsHead } from "@/lib/me";
import { schoolShape } from "@/lib/school";

const anyExample = (strands: Strand[]): boolean => strands.some(strand => strand.isPlaceholder || anyExample(strand.children));

export default function OneSubject() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const head = useIsHead();
  const subject = useQuery(subjectOf(id));
  const shape = useQuery(schoolShape);
  const changed = useSubjectsChanged();
  const [open, setOpen] = useState<"change" | "remove" | null>(null);
  const change = useMutation({
    mutationFn: (body: Parameters<Parameters<typeof SubjectForm>[0]["onSubmit"]>[0]) =>
      answer(api.PATCH("/learning-areas/{id}", { params: { path: { id } }, body })),
    onSuccess: () => setOpen(null),
    onSettled: changed,
  });
  const remove = useMutation({
    mutationFn: () => answer(api.DELETE("/learning-areas/{id}", { params: { path: { id } } })),
    onSuccess: () => {
      router.push("/subjects");
      return changed();
    },
  });

  if (!subject.data || !shape.data) {
    return (
      <>
        <PageTitle>Subject</PageTitle>
        <Waiting query={subject.data ? shape : subject} />
      </>
    );
  }

  const { name, code, gradeLevelId, isCore, sequence, strands } = subject.data;
  const grade = shape.data.grades.find(one => one.id === gradeLevelId);
  const show = (what: typeof open) => {
    change.reset();
    remove.reset();
    setOpen(what);
  };

  return (
    <>
      <Stale query={subject} />
      <div className="space-y-1">
        <p><TextLink href="/subjects">All subjects</TextLink></p>
        <PageTitle>{name}</PageTitle>
        <p>{`${grade ? `${grade.name} only` : "Taught in more than one grade"}.${isCore ? "" : " Only some pupils take it."}`}</p>
        {head && !open && (
          <p className="flex gap-5">
            <LinkButton onClick={() => show("change")}>Change the subject</LinkButton>
            <LinkButton className="text-owed hover:text-owed" onClick={() => show("remove")}>Remove it</LinkButton>
          </p>
        )}
      </div>

      {open === "change" && (
        <SubjectForm
          title="Change the subject"
          action="Save"
          start={{ name, code, gradeLevelId, isCore, sequence }}
          grades={shape.data.grades}
          pending={change.isPending}
          error={change.error}
          onSubmit={typed => change.mutate(typed)}
          onCancel={() => show(null)}
        />
      )}
      {open === "remove" && (
        <FormCard title={`Remove ${name}?`} action="Remove" doing="Removing…" undo pending={remove.isPending} error={remove.error} onSubmit={() => remove.mutate()} onCancel={() => show(null)}>
          <p>For a subject you do not teach. Its strands go with it. One that has been assessed cannot be removed.</p>
        </FormCard>
      )}

      {anyExample(strands) && (
        <Alert variant="plain">Strands marked “Example” are not the wording of the curriculum designs. Put yours in their place before you give levels for them: report cards print these words.</Alert>
      )}
      <Strands subjectId={id} strands={strands} head={head} />
    </>
  );
}
