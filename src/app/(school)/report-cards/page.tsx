"use client";

import { useQuery } from "@tanstack/react-query";

import { ClassChoice } from "@/components/class-choice";
import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { CardList } from "@/components/report-card/card-list";
import { MakeCards } from "@/components/report-card/make-cards";
import { Remarks } from "@/components/report-card/remarks";
import { NoTerms, TermChoice, useTerm } from "@/components/term-choice";
import { PlainLink, TextLink } from "@/components/text-link";
import { Alert } from "@/components/ui/alert";
import { counted } from "@/lib/counted";
import { rollOf } from "@/lib/marks";
import { useIsHead, useMe } from "@/lib/me";
import { cardsIn, classFile, resultsMissing } from "@/lib/report-cards";
import { classesIn, ownClass, type SchoolClass, type SchoolShape, type Term } from "@/lib/school";
import { useKept } from "@/lib/use-kept";

export default function ReportCards() {
  const { shape, terms, term, choose } = useTerm();
  return (
    <>
      <div className="space-y-1">
        <PageTitle>Report cards</PageTitle>
        <p className="max-w-prose text-muted-foreground">
          Made from the results, then the class teacher and the head write on them, then the parents get to see them.
        </p>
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
  const of = classes.find(one => one.id === asked) ?? ownClass(classes, me?.userId);
  return (
    <>
      <div className="grid max-w-xl gap-4 sm:grid-cols-2">
        <TermChoice terms={terms} term={term} choose={choose} />
        {of && <ClassChoice classes={classes} value={of.id} onChange={event => setClass(event.target.value)} />}
      </div>
      {of ? <InClass key={`${term.id} ${of.id}`} term={term} of={of} /> : <p>{`There are no classes in ${term.year} yet.`}</p>}
    </>
  );
}

function InClass({ term, of }: { term: Term; of: SchoolClass }) {
  const me = useMe().data;
  const head = useIsHead();
  const roll = useQuery(rollOf(of.id, term.id));
  const cards = useQuery(cardsIn(term.id, { streamId: of.id }));
  const missing = useQuery({ ...resultsMissing(term), enabled: head });

  if (!roll.data || !cards.data || (head && missing.data === undefined))
    return <Waiting query={!roll.data ? roll : !cards.data ? cards : missing} />;
  if (roll.data.length === 0)
    return <p role="status">{`Nobody was in ${of.name} in ${term.name}.`}</p>;

  const cardOf = new Map(cards.data.map(card => [card.enrollmentId, card]));
  const rows = roll.data.flatMap((pupil) => {
    const card = cardOf.get(pupil.enrollmentId);
    return card ? [{ pupil, card }] : [];
  });
  const without = roll.data.filter(pupil => !cardOf.has(pupil.enrollmentId));
  const waiting = rows.filter(({ card }) => !card.releasedAt);
  const released = rows.filter(({ card }) => card.releasedAt);
  const outdated = waiting.filter(({ card }) => card.isOutdated);
  const held = head && missing.data === true && without.length + waiting.length > 0;

  return (
    <>
      <Stale query={head ? [cards, roll, missing] : [cards, roll]} />
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <p role="status">
          {rows.length === 0
            ? `No report cards are made for ${of.name} in ${term.name} yet.`
            : `${counted(rows.length, "report card is", "report cards are")} made for ${counted(roll.data.length, "pupil", "pupils")}. The parents have ${released.length === 0 ? "none of them yet" : released.length === rows.length ? "them all" : released.length}.`}
        </p>
        {rows.length > 0 && <PlainLink href={classFile(term.id, of.id)} target="_blank">{rows.length === 1 ? "Print it" : `Print all ${rows.length}`}</PlainLink>}
        {waiting.length > 0 && <p className="text-muted-foreground">Until the parents have it, a card prints with NOT RELEASED across it.</p>}
      </div>

      {held && (
        <Alert variant="problem">
          {`Marking was opened again, so some results of ${term.name} are missing. Work them out again under `}
          <TextLink href={`/results?term=${term.id}&class=${of.id}`}>Results</TextLink>
          {" before you make report cards or let the parents see them."}
        </Alert>
      )}
      {!held && outdated.length > 0 && (
        <Alert variant="problem">
          {`Something on ${counted(outdated.length, "report card", "report cards")} has changed since ${outdated.length === 1 ? "it was" : "they were"} made, such as a mark, a position or a name. `}
          {`${outdated.length === 1 ? "It has" : "They have"} to be made again before the parents can have ${outdated.length === 1 ? "it" : "them"}${head ? "" : ", which the head does"}.`}
        </Alert>
      )}
      {without.length + outdated.length > 0 && (head
        ? <MakeCards term={term} of={of} without={without} outdated={outdated} held={held} />
        : rows.length === 0 && <p>The head makes them, once the results are worked out.</p>)}

      {waiting.length > 0 && (head || of.classTeacherId === me?.userId
        ? <Remarks term={term} of={of} rows={waiting} head={head} held={held} />
        : <CardList title="Not with the parents yet" of={of} rows={waiting} />)}
      {released.length > 0 && (
        <CardList title="With the parents" of={of} rows={released}>
          {head && <p><TextLink href={`/report-cards/text?term=${term.id}&class=${of.id}`}>Tell the parents by text</TextLink></p>}
        </CardList>
      )}
    </>
  );
}
