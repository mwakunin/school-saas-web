"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useState } from "react";

import { ClassChoice } from "@/components/class-choice";
import { Choice } from "@/components/field";
import { AssessmentForm, type SetUp } from "@/components/marks/assessment-form";
import { OpenAgain, PutBack, Remove } from "@/components/marks/finish";
import { MarkSheet } from "@/components/marks/mark-sheet";
import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { LinkButton, TextLink } from "@/components/text-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { type Strand, subjectOf, taughtIn } from "@/lib/curriculum";
import { onDay } from "@/lib/dates";
import { assessmentOf, type Kind, KINDS, type Marked, partsOf, rollOf, useMarksChanged } from "@/lib/marks";
import { useMe } from "@/lib/me";
import { classesIn, ownClass, schoolShape, type SchoolShape } from "@/lib/school";
import { useKept } from "@/lib/use-kept";

export default function OneAssessment() {
  const { id } = useParams<{ id: string }>();
  const marked = useQuery(assessmentOf(id));
  const shape = useQuery(schoolShape);
  if (!marked.data || !shape.data) {
    return (
      <>
        <PageTitle>Marks</PageTitle>
        <Waiting query={marked.data ? shape : marked} />
      </>
    );
  }
  return (
    <>
      <Stale query={marked} />
      <Loaded marked={marked.data} shape={shape.data} />
    </>
  );
}

function Loaded({ marked, shape }: { marked: Marked; shape: SchoolShape }) {
  const me = useMe().data;
  const term = shape.terms.find(one => one.id === marked.termId)!;
  const subject = useQuery(subjectOf(marked.learningAreaId));
  const classes = classesIn(shape, term.academicYearId).filter(one => !subject.data || taughtIn([subject.data], one).length > 0 || one.id === marked.streamId);
  const [asked, setClass] = useKept("class");
  // One set for a whole grade does not say which, so it is marked a class at a time.
  const of = classes.find(one => one.id === (marked.streamId ?? asked)) ?? ownClass(classes, me?.userId);
  const roll = useQuery(rollOf(of?.id ?? "", term.id));
  const [open, setOpen] = useState<"change" | "again" | "remove" | null>(null);
  const changed = useMarksChanged();

  const change = useMutation({
    mutationFn: ({ title, kind, maxScore, weight, administeredOn }: SetUp) =>
      answer(api.PATCH("/assessments/{id}", { params: { path: { id: marked.id } }, body: { title, kind, maxScore, weight, administeredOn } })),
    onSuccess: () => setOpen(null),
    onSettled: changed,
  });

  const finished = Boolean(marked.publishedAt);
  const removed = Boolean(marked.voidedAt);

  // What a form was opened for has happened, also when no answer came to say so.
  const stage = removed ? "removed" : finished ? "finished" : "marking";
  const [before, setBefore] = useState(stage);
  if (stage !== before) {
    setBefore(stage);
    setOpen(null);
  }

  const show = (what: typeof open) => {
    change.reset();
    setOpen(what);
  };

  return (
    <>
      <div className="space-y-1">
        <p><TextLink href={`/marks?term=${term.id}${of ? `&class=${of.id}` : ""}`}>{`${of?.name ?? "All"} marks`}</TextLink></p>
        <PageTitle tab={marked.title}>{marked.title}</PageTitle>
        <p>{[subject.data?.name, of?.name, term.name].filter(Boolean).join(", ")}</p>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {removed ? <Badge>Removed</Badge> : <Badge variant={finished ? "done" : "waiting"}>{finished ? "Finished" : "Being marked"}</Badge>}
          <span className="text-muted-foreground">
            {[KINDS[marked.kind as Kind], marked.administeredOn && onDay(marked.administeredOn), marked.weight && `weight ${Number(marked.weight)}`].filter(Boolean).join(", ")}
          </span>
          {!finished && !removed && !open && (
            <>
              <LinkButton onClick={() => show("change")}>Change how it is set up</LinkButton>
              <LinkButton onClick={() => show("remove")}>Remove it</LinkButton>
            </>
          )}
        </p>
      </div>

      {open === "change" && (
        <AssessmentForm
          title="Change how it is set up"
          action="Save"
          start={{
            learningAreaId: marked.learningAreaId,
            title: marked.title,
            kind: marked.kind as Kind,
            maxScore: marked.maxScore,
            weight: marked.weight === null ? null : Number(marked.weight),
            administeredOn: marked.administeredOn,
          }}
          fixed={marked.scores.some(score => score.rawScore !== null || score.level !== null)}
          pending={change.isPending}
          error={change.error}
          onSubmit={typed => change.mutate(typed)}
          onCancel={() => show(null)}
        />
      )}

      {open === "remove" && <Remove marked={marked} onDone={() => show(null)} />}
      {removed && <PutBack marked={marked} />}

      {marked.streamId === null && of && (
        <div className="max-w-60"><ClassChoice classes={classes} value={of.id} onChange={event => setClass(event.target.value)} /></div>
      )}

      {!subject.data || !roll.data
        ? <Waiting query={subject.data ? roll : subject} />
        : roll.data.length === 0
          ? <p>{`Nobody was in ${of?.name ?? "this class"} in ${term.name}.`}</p>
          : marked.maxScore === null
            ? <Levels key={of?.id} marked={marked} roll={roll.data} strands={subject.data.strands} subjectId={subject.data.id} className={of!.name} />
            : <MarkSheet key={of?.id} marked={marked} roll={roll.data} parts={null} className={of!.name} />}

      {finished && (open === "again"
        ? <OpenAgain marked={marked} subject={subject.data?.name ?? ""} onDone={() => show(null)} />
        : <Button variant="undo" onClick={() => show("again")}>Open it again to change a mark</Button>)}
    </>
  );
}

/** More columns than fit across a desk are shown a strand at a time. */
const ACROSS = 8;

function Levels({ strands, subjectId, ...sheet }: { strands: Strand[]; subjectId: string } & Omit<Parameters<typeof MarkSheet>[0], "parts" | "strandId" | "reveal">) {
  const parts = partsOf(strands);
  const [strandId, setStrand] = useState(parts.length > ACROSS ? strands[0]?.id ?? "" : "");
  if (parts.length === 0) {
    return (
      <p>
        {"Levels are given for each sub-strand, and this subject has none yet. "}
        <TextLink href={`/subjects/${subjectId}`}>Add its strands</TextLink>
      </p>
    );
  }
  return (
    <>
      {strands.length > 1 && (
        <Choice label="Strand" className="max-w-md" value={strandId} onChange={event => setStrand(event.target.value)}>
          <option value="">All of them</option>
          {strands.map(strand => <option key={strand.id} value={strand.id}>{`${strand.code ?? ""} ${strand.title}`.trim()}</option>)}
        </Choice>
      )}
      <MarkSheet {...sheet} parts={parts} strandId={strandId} reveal={setStrand} />
    </>
  );
}
