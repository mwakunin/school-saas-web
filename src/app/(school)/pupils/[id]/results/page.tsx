"use client";

import { useQueries, useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";

import { Choice } from "@/components/field";
import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { Card } from "@/components/report-card/card";
import { PlainLink } from "@/components/text-link";
import { RowName, Table, TableHead, Td, Th, Tr } from "@/components/ui/table";
import { type Subject, subjects } from "@/lib/curriculum";
import { onDay, today } from "@/lib/dates";
import { levelNamed } from "@/lib/levels";
import { classOf } from "@/lib/pupil";
import { fullName, type Pupil, pupilOf } from "@/lib/register";
import { cardFile, cardsIn, type ReportCard } from "@/lib/report-cards";
import { averageOf, outOf100, type Result, resultsIn } from "@/lib/results";
import { schoolDetails, schoolShape, type SchoolShape, type Term } from "@/lib/school";
import { useKept } from "@/lib/use-kept";

type Placed = Pupil["enrollments"][number];

export default function PupilResults() {
  const { id } = useParams<{ id: string }>();
  const pupil = useQuery(pupilOf(id));
  const shape = useQuery(schoolShape);

  if (!pupil.data || !shape.data) {
    return (
      <>
        <PageTitle>Pupil</PageTitle>
        <Waiting query={pupil.data ? shape : pupil} />
      </>
    );
  }
  return (
    <>
      <Stale query={pupil} />
      <div className="space-y-1">
        <PageTitle tab={`Results of ${fullName(pupil.data)}`}>{fullName(pupil.data)}</PageTitle>
        <p>{`${classOf(pupil.data)}, admission number ${pupil.data.admissionNumber}`}</p>
      </div>
      <Classes pupil={pupil.data} shape={shape.data} />
    </>
  );
}

/** The terms somebody was in a class for, the first one first, leaving out what is still to come. */
function termsIn({ startedOn, endedOn, streamId }: Placed, { terms, classes }: SchoolShape): Term[] {
  const year = classes.find(one => one.id === streamId)?.academicYearId;
  return terms
    .filter(term => term.academicYearId === year && term.startsOn <= today() && term.endsOn >= startedOn && (endedOn === null || term.startsOn <= endedOn))
    .toReversed();
}

function Classes({ pupil, shape }: { pupil: Pupil; shape: SchoolShape }) {
  const [asked, choose] = useKept("class");
  const been = pupil.enrollments
    .map(one => ({ ...one, name: `${one.stream.gradeLevel.name} ${one.stream.name}, ${shape.classes.find(of => of.id === one.streamId)?.year ?? ""}`, terms: termsIn(one, shape) }))
    .filter(one => one.terms.length > 0)
    .toSorted((a, b) => b.startedOn.localeCompare(a.startedOn));
  const chosen = been.find(one => one.id === asked) ?? been[0];
  if (!chosen)
    return <p>They have not been in a class here during a term yet, so there are no results.</p>;
  return (
    <>
      {been.length > 1
        ? (
            <Choice label="Class" className="max-w-60" value={chosen.id} onChange={event => choose(event.target.value)}>
              {been.map(one => <option key={one.id} value={one.id}>{one.name}</option>)}
            </Choice>
          )
        : <h2>{chosen.name}</h2>}
      <InClass key={chosen.id} name={chosen.name} enrollmentId={chosen.id} terms={chosen.terms} />
    </>
  );
}

function InClass({ name, enrollmentId, terms }: { name: string; enrollmentId: string; terms: Term[] }) {
  const all = useQuery(subjects);
  const school = useQuery(schoolDetails);
  const results = useQueries({ queries: terms.map(term => resultsIn(term.id, { enrollmentId })) });
  const cards = useQueries({ queries: terms.map(term => cardsIn(term.id, { enrollmentId })) });
  const queries = [all, school, ...results, ...cards];
  const waiting = queries.find(query => !query.data);
  if (waiting)
    return <Waiting query={waiting} />;

  const made = terms.flatMap((term, at) => (cards[at]!.data ?? []).map(card => ({ term, card }))).toReversed();
  const byTerm = results.map(({ data }) => data ?? []);
  return (
    <>
      <Stale query={queries} />
      {byTerm.every(one => one.length === 0)
        ? <p role="status">{`There are no results for ${name} yet. They are worked out from the finished marks, a term at a time.`}</p>
        : <Year name={name} terms={terms} byTerm={byTerm} subjects={all.data!} places={school.data!.showsPositions} />}
      {made.map(({ term, card }) => <MadeCard key={card.id} term={term} card={card} />)}
    </>
  );
}

/** How each subject went, one term next to the other. */
function Year({ name, terms, byTerm, subjects, places }: { name: string; terms: Term[]; byTerm: Result[][]; subjects: Subject[]; places: boolean }) {
  const has = new Set(byTerm.flat().map(one => one.learningAreaId));
  const averages = byTerm.map(results => averageOf(results.map(one => one.meanScore)));
  return (
    <Table caption={`Results in ${name}`} className="max-w-2xl">
      <TableHead>
        <Th>Subject</Th>
        {terms.map(term => <Th key={term.id} figure>{`Term ${term.number}`}</Th>)}
      </TableHead>
      <tbody>
        {subjects.filter(subject => has.has(subject.id)).map(subject => (
          <Tr key={subject.id}>
            <RowName>{subject.name}</RowName>
            {terms.map((term, at) => {
              const result = byTerm[at]!.find(one => one.learningAreaId === subject.id);
              const level = levelNamed(result?.overallLevel ?? null);
              return (
                <Td key={term.id} figure>
                  {result?.meanScore && outOf100(result.meanScore)}
                  {level && (
                    <span className="block">
                      <abbr aria-hidden title={level.name} className="no-underline">{level.letters}</abbr>
                      <span className="sr-only">{level.name}</span>
                    </span>
                  )}
                  {!result && <span className="text-muted-foreground">–</span>}
                  {places && result?.streamPosition && <span className="block text-base text-muted-foreground">{`${result.streamPosition} of ${result.outOf}`}</span>}
                </Td>
              );
            })}
          </Tr>
        ))}
      </tbody>
      {averages.some(average => average !== null) && (
        <tfoot>
          <Tr>
            <RowName className="font-semibold">Average</RowName>
            {averages.map((average, at) => <Td key={terms[at]!.id} figure className="font-semibold">{average !== null && outOf100(average)}</Td>)}
          </Tr>
        </tfoot>
      )}
    </Table>
  );
}

function MadeCard({ term, card }: { term: Term; card: ReportCard }) {
  const title = `Report card, ${term.name}`;
  return (
    <section aria-label={title} className="space-y-2">
      <h2>{title}</h2>
      <p className="flex flex-wrap gap-x-5 gap-y-1">
        <span className="text-muted-foreground">
          {card.releasedAt
            ? `With the parents since ${onDay(card.releasedAt)}`
            : `Not with the parents yet${card.isOutdated ? ". Something on it has changed since it was made" : ""}`}
        </span>
        <PlainLink href={cardFile(card.id)} target="_blank">Print it</PlainLink>
      </p>
      <details>
        <summary className="min-h-6 w-fit font-semibold text-primary">Read it here</summary>
        <div className="pt-3"><Card title={title} {...card} /></div>
      </details>
    </section>
  );
}
