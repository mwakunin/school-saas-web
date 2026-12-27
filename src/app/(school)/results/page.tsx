"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { Choice } from "@/components/field";
import { PageTitle, Waiting } from "@/components/page-states";
import { ClassResults } from "@/components/results/class-results";
import { GradeOrder } from "@/components/results/grade-order";
import { WorkOut } from "@/components/results/work-out";
import { NoTerms, TermChoice, useTerm } from "@/components/term-choice";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { counted } from "@/lib/counted";
import { useIsHead, useMe } from "@/lib/me";
import { classesIn, ownClass, schoolDetails, type SchoolShape, type Term } from "@/lib/school";
import { useKept } from "@/lib/use-kept";

export default function Results() {
  const { shape, terms, term, choose } = useTerm();
  return (
    <>
      <div className="space-y-1">
        <PageTitle>Results</PageTitle>
        <p className="text-muted-foreground">What a term’s finished assessments come to.</p>
      </div>
      {!shape.data
        ? <Waiting query={shape} />
        : term ? <InTerm shape={shape.data} terms={terms} term={term} choose={choose} /> : <NoTerms />}
    </>
  );
}

const GRADE = "grade:";

function InTerm({ shape, terms, term, choose }: { shape: SchoolShape; terms: Term[]; term: Term; choose: (id: string) => void }) {
  const me = useMe().data;
  const head = useIsHead();
  const school = useQuery(schoolDetails);
  const [asked, setClass] = useKept("class");
  /** The term being worked out. Another can be chosen before the answer comes, and what comes then is about this one. */
  const [workingOut, setWorkingOut] = useState<string | null>(null);
  const [done, setDone] = useState<{ term: Term; pupils: number } | null>(null);

  const classes = classesIn(shape, term.academicYearId);
  const grades = shape.grades.filter(grade => classes.some(one => one.gradeLevelId === grade.id));
  const grade = school.data?.showsPositions ? grades.find(one => `${GRADE}${one.id}` === asked) : undefined;
  const of = classes.find(one => one.id === asked) ?? ownClass(classes, me?.userId);

  if (!school.data)
    return <Waiting query={school} />;

  return (
    <>
      <div className="grid max-w-xl gap-4 sm:grid-cols-2">
        <TermChoice
          terms={terms}
          term={term}
          choose={(id) => {
            choose(id);
            setDone(null);
          }}
        />
        {of && (
          <Choice label="Class" value={grade ? asked! : of.id} onChange={event => setClass(event.target.value)}>
            {grades.map(one => (
              <optgroup key={one.id} label={one.name}>
                {classes.filter(c => c.gradeLevelId === one.id).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                {school.data.showsPositions && <option value={`${GRADE}${one.id}`}>{`All of ${one.name}, in order`}</option>}
              </optgroup>
            ))}
          </Choice>
        )}
      </div>
      {done && (
        <Alert variant="done" role="status">
          {done.pupils > 0
            ? `Worked out for the ${counted(done.pupils, "pupil", "pupils")} of ${done.term.name}.`
            : `Nobody was in a class in ${done.term.name}, so there was nothing to work out.`}
        </Alert>
      )}
      {!of && <p>{`There are no classes in ${term.year} yet.`}</p>}
      {of && head && (workingOut === term.id
        ? (
            <WorkOut
              key={term.id}
              term={term}
              of={of}
              onDone={(pupils) => {
                setDone({ term, pupils });
                setWorkingOut(now => now === term.id ? null : now);
              }}
              onCancel={() => setWorkingOut(null)}
            />
          )
        : (
            <Button
              variant="plain"
              onClick={() => {
                setDone(null);
                setWorkingOut(term.id);
              }}
            >
              {`Work out the results of ${term.name}`}
            </Button>
          ))}
      {of && (grade
        ? <GradeOrder term={term} grade={grade} />
        : <ClassResults key={`${term.id} ${of.id}`} term={term} of={of} ranked={school.data.showsPositions} />)}
    </>
  );
}
