"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ClassChoice } from "@/components/class-choice";
import { AssessmentForm, type SetUp } from "@/components/marks/assessment-form";
import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { NoTerms, TermChoice, useTerm } from "@/components/term-choice";
import { TextLink } from "@/components/text-link";
import { Button } from "@/components/ui/button";
import { RowName, Table, TableHead, Td, Th, Tr } from "@/components/ui/table";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { type Subject, subjects, taughtIn } from "@/lib/curriculum";
import { onDay, today } from "@/lib/dates";
import { type Assessment, assessmentsOf, KINDS, removedIn, satIn, useMarksChanged } from "@/lib/marks";
import { useMe } from "@/lib/me";
import { classesIn, ownClass, type SchoolClass, type SchoolShape, type Term } from "@/lib/school";
import { useKept } from "@/lib/use-kept";

export default function Marks() {
  const { shape, terms, term, choose } = useTerm();
  return (
    <>
      <div className="space-y-1">
        <PageTitle>Marks</PageTitle>
        <p className="text-muted-foreground">Exams, CATs and tasks, one class at a time.</p>
      </div>
      {!shape.data
        ? <Waiting query={shape} />
        : term ? <InTerm shape={shape.data} terms={terms} term={term} choose={choose} /> : <NoTerms />}
    </>
  );
}

function InTerm({ shape, terms, term, choose }: { shape: SchoolShape; terms: Term[]; term: Term; choose: (id: string) => void }) {
  const me = useMe().data;
  const [asked, setClass] = useKept("class");
  const classes = classesIn(shape, term.academicYearId);
  const chosen = classes.find(one => one.id === asked) ?? ownClass(classes, me?.userId);
  return (
    <>
      <div className="grid max-w-xl gap-4 sm:grid-cols-2">
        <TermChoice terms={terms} term={term} choose={choose} />
        {chosen && <ClassChoice classes={classes} value={chosen.id} onChange={event => setClass(event.target.value)} />}
      </div>
      {chosen ? <InClass key={`${term.id} ${chosen.id}`} term={term} of={chosen} /> : <p>{`There are no classes in ${term.year} yet.`}</p>}
    </>
  );
}

function InClass({ term, of }: { term: Term; of: SchoolClass }) {
  const router = useRouter();
  const list = useQuery(assessmentsOf(term.id, of.id));
  const removed = useQuery(removedIn(term.id, of.id));
  const all = useQuery(subjects);
  const changed = useMarksChanged();
  const [open, setOpen] = useState(false);

  const add = useMutation({
    mutationFn: ({ maxScore, weight, administeredOn, ...typed }: SetUp) => answer(api.POST("/assessments", {
      body: {
        ...typed,
        termId: term.id,
        streamId: of.id,
        maxScore: maxScore ?? undefined,
        weight: weight ?? undefined,
        administeredOn: administeredOn ?? undefined,
      },
    })),
    onSuccess: ({ id }) => router.push(`/marks/${id}`),
    onSettled: changed,
  });

  if (!list.data || !removed.data || !all.data)
    return <Waiting query={!list.data ? list : !removed.data ? removed : all} />;

  const nameOf = new Map(all.data.map(subject => [subject.id, subject.name]));
  const taught = taughtIn(all.data, of);
  const here = satIn(of, list.data, all.data);
  const marking = here.filter(one => !one.publishedAt);
  const finished = here.filter(one => one.publishedAt).toReversed();
  const off = satIn(of, removed.data, all.data);

  return (
    <>
      <Stale query={[list, removed]} />
      {open
        ? (
            <AssessmentForm
              title={`Set up an assessment for ${of.name}`}
              action="Set it up"
              start={{ learningAreaId: "", title: "", kind: "exam", maxScore: 100, weight: null, administeredOn: today() }}
              subjects={taught}
              pending={add.isPending}
              error={add.error}
              unsure="Look for it in the list below before you press again."
              onSubmit={typed => add.mutate(typed)}
              onCancel={() => {
                add.reset();
                setOpen(false);
              }}
            />
          )
        : taught.length === 0
          ? <NoSubjects subjects={all.data} />
          : <Button onClick={() => setOpen(true)}>Set up an assessment</Button>}

      {here.length === 0 && !open && <p>{`Nothing is set up for ${of.name} in ${term.name} yet.`}</p>}
      {marking.length > 0 && <List title="Being marked" of={of} list={marking} nameOf={nameOf} />}
      {finished.length > 0 && <List title="Finished" of={of} list={finished} nameOf={nameOf} />}
      {off.length > 0 && <List title="Removed" of={of} list={off} nameOf={nameOf} />}
    </>
  );
}

function NoSubjects({ subjects }: { subjects: Subject[] }) {
  return (
    <p>
      {subjects.length === 0 ? "The school has no subjects yet. The head adds them under " : "No subject is taught in this grade yet. The head adds them under "}
      <TextLink href="/subjects">Subjects</TextLink>
      .
    </p>
  );
}

function List({ title, of, list, nameOf }: { title: string; of: SchoolClass; list: Assessment[]; nameOf: Map<string, string> }) {
  return (
    <section aria-label={title} className="space-y-2">
      <h2>{title}</h2>
      <Table caption={`${title}, ${of.name}`} className="max-w-3xl">
        <TableHead>
          <Th>Assessment</Th>
          <Th from="sm">Kind</Th>
          <Th from="sm">Day</Th>
          <Th figure>Out of</Th>
        </TableHead>
        <tbody>
          {list.map(one => (
            <Tr key={one.id}>
              <RowName>
                <TextLink href={`/marks/${one.id}${one.streamId ? "" : `?class=${of.id}`}`}>{one.title}</TextLink>
                <span className="block">{nameOf.get(one.learningAreaId)}</span>
              </RowName>
              <Td from="sm">{KINDS[one.kind as keyof typeof KINDS] ?? one.kind}</Td>
              <Td from="sm">{one.administeredOn && onDay(one.administeredOn)}</Td>
              <Td figure>{one.maxScore ?? "Levels"}</Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    </section>
  );
}
