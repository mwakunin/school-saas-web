"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";

import { NotTheirs } from "@/components/not-theirs";
import { Stale, Waiting } from "@/components/page-states";
import { Card, SubjectTable } from "@/components/report-card/card";
import { PlainLink } from "@/components/text-link";
import { termName } from "@/lib/account";
import { onDay } from "@/lib/dates";
import { cardsOf, type ChildCard, childCardFile, marksOf, type TermMarks } from "@/lib/portal";

interface TermSeen {
  termId: string;
  year: number;
  termNumber: number;
  marks?: TermMarks["learningAreas"];
  card?: ChildCard;
}

/** Each term that has something to show, the newest first. */
function termsSeen(marks: TermMarks[], cards: ChildCard[]): TermSeen[] {
  const seen = new Map<string, TermSeen>(marks.map(({ learningAreas, ...term }) => [term.termId, { ...term, marks: learningAreas }]));
  for (const card of cards) {
    const { number, startsOn } = card.snapshot.term;
    seen.set(card.termId, { termId: card.termId, year: Number(startsOn.slice(0, 4)), termNumber: number, ...seen.get(card.termId), card });
  }
  return [...seen.values()].toSorted((a, b) => b.year - a.year || b.termNumber - a.termNumber);
}

export default function Results() {
  const { id } = useParams<{ id: string }>();
  const marks = useQuery(marksOf(id));
  const cards = useQuery(cardsOf(id));
  if (marks.data === null || cards.data === null)
    return <NotTheirs />;
  if (!marks.data || !cards.data)
    return <Waiting query={marks.data ? cards : marks} />;

  const terms = termsSeen(marks.data, cards.data);
  return (
    <>
      <Stale query={[marks, cards]} />
      {terms.length === 0 && <p>There are no results yet. They come here when the school has finished marking.</p>}
      {terms.map((term, at) => (
        <details key={term.termId} open={at === 0} className="max-w-2xl border-b border-border pb-4">
          <summary className="min-h-6"><h2 className="inline">{termName(term)}</h2></summary>
          <div className="space-y-3 pt-3">
            {term.card
              ? <Released childId={id} name={termName(term)} card={term.card} />
              : (
                  <>
                    <p className="text-muted-foreground">These are the marks so far. The report card is not out yet.</p>
                    <SubjectTable caption={`Results for ${termName(term)}`} areas={term.marks ?? []} />
                  </>
                )}
          </div>
        </details>
      ))}
    </>
  );
}

/** The report card, as it was on the day the school made it. */
function Released({ childId, name, card }: { childId: string; name: string; card: ChildCard }) {
  const { snapshot: { class: { gradeLevelName, streamName } } } = card;
  return (
    <>
      <p className="flex flex-wrap gap-x-5 gap-y-1">
        <span className="text-muted-foreground">{`Report card for ${gradeLevelName} ${streamName}, given on ${onDay(card.releasedAt)}`}</span>
        <PlainLink href={childCardFile(childId, card.id)} target="_blank">
          Print or keep it
          <span className="sr-only">{` (${name})`}</span>
        </PlainLink>
      </p>
      <Card title={`Report card, ${name}`} {...card} />
    </>
  );
}
