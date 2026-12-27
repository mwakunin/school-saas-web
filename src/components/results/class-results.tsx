import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { counted } from "@/lib/counted";
import { type Subject, subjects } from "@/lib/curriculum";
import { atTime } from "@/lib/dates";
import { LEVELS, levelNamed } from "@/lib/levels";
import { type Assessment, assessmentsOf, type OnRoll, rollOf, satIn } from "@/lib/marks";
import { useIsHead } from "@/lib/me";
import { fullName } from "@/lib/register";
import { averageOf, finishedSince, orderOf, outOf100, type Result, resultsIn } from "@/lib/results";
import type { SchoolClass, Term } from "@/lib/school";

import { Choice } from "../field";
import { Stale, Waiting } from "../page-states";
import { TextLink } from "../text-link";
import { Alert } from "../ui/alert";
import { RowName, Table, TableHead, Td, Th, Tr } from "../ui/table";

/** One class's results in every subject. */
export function ClassResults({ term, of, ranked }: { term: Term; of: SchoolClass; ranked: boolean }) {
  const results = useQuery(resultsIn(term.id, { streamId: of.id }));
  const roll = useQuery(rollOf(of.id, term.id));
  const assessments = useQuery(assessmentsOf(term.id, of.id));
  const all = useQuery(subjects);
  const order = useQuery({ ...orderOf(term.id, { streamId: of.id }), enabled: ranked });

  const queries = [results, roll, assessments, all, ...ranked ? [order] : []];
  const waiting = queries.find(query => !query.data);
  if (waiting)
    return <Waiting query={waiting} />;

  const places = new Map((order.data ?? []).map(row => [row.enrollmentId, row.position]));
  return (
    <>
      <Stale query={queries} />
      <Standing term={term} of={of} results={results.data!} assessments={satIn(of, assessments.data!, all.data!)} subjects={all.data!} />
      {results.data!.length > 0 && <Sheet term={term} of={of} roll={roll.data!} results={results.data!} subjects={all.data!} places={ranked ? places : null} />}
    </>
  );
}

/** Whether these results are everything there is. */
function Standing({ term, of, results, assessments, subjects }: { term: Term; of: SchoolClass; results: Result[]; assessments: Assessment[]; subjects: Subject[] }) {
  const head = useIsHead();
  const names = (list: Assessment[]) =>
    list.map(one => `${one.title} (${subjects.find(subject => subject.id === one.learningAreaId)?.name ?? "a subject"})`).join(", ");
  const marking = assessments.filter(one => !one.publishedAt);
  const finished = assessments.length - marking.length;
  const since = finishedSince(results, assessments);
  const again = head ? "Work the results out again to count" : "The head works the results out again to count";

  return (
    <div className="max-w-prose space-y-3">
      {results.length === 0
        ? (
            <p role="status">
              {finished === 0
                ? `No marking is finished for ${of.name} in ${term.name}, so there is nothing to work out yet.`
                : `The results of ${term.name} are not worked out yet for ${of.name}. ${counted(finished, "assessment is", "assessments are")} finished.${head ? "" : " The head works them out."}`}
            </p>
          )
        : <p className="text-muted-foreground">{`Worked out ${atTime(results.map(one => one.computedAt).toSorted()[0]!)}.`}</p>}
      {results.length > 0 && since.length > 0 && (
        <Alert>{`Finished since then: ${names(since)}. ${again} ${since.length === 1 ? "it" : "them"}.`}</Alert>
      )}
      {marking.length > 0 && (
        <p>
          {`Not counted, because ${marking.length === 1 ? "it is" : "they are"} still being marked: ${names(marking)}. `}
          <TextLink href={`/marks?term=${term.id}&class=${of.id}`}>Go to the marks</TextLink>
        </p>
      )}
    </div>
  );
}

const NONE = <span className="text-muted-foreground">–</span>;
const shown = (mean: string | number | null) => mean === null ? NONE : outOf100(mean);

function Sheet({ term, of, roll, results, subjects, places }: {
  term: Term;
  of: SchoolClass;
  roll: OnRoll[];
  results: Result[];
  subjects: Subject[];
  /** Null at a school that does not publish positions. */
  places: Map<string, number> | null;
}) {
  const [byName, setByName] = useState(false);
  const has = new Set(results.map(one => one.learningAreaId));
  const columns = subjects.filter(subject => has.has(subject.id));
  const cells = new Map(results.map(one => [`${one.enrollmentId} ${one.learningAreaId}`, one]));
  const at = (enrollmentId: string, subject: Subject) => cells.get(`${enrollmentId} ${subject.id}`);
  const marks = results.some(one => one.meanScore !== null);

  const rows = roll.map(pupil => ({ pupil, average: averageOf(columns.map(subject => at(pupil.enrollmentId, subject)?.meanScore)) }));
  const last = roll.length + 1;
  const placeOf = (pupil: OnRoll) => places?.get(pupil.enrollmentId) ?? last;
  const sorted = places && !byName ? rows.toSorted((a, b) => placeOf(a.pupil) - placeOf(b.pupil)) : rows;

  return (
    <div className="space-y-4">
      {places && places.size > 0 && (
        <Choice label="In order of" className="max-w-60" value={byName ? "name" : "place"} onChange={event => setByName(event.target.value === "name")}>
          <option value="place">Place</option>
          <option value="name">Name</option>
        </Choice>
      )}
      <Table caption={`Results of ${of.name}, ${term.name}`} className={columns.length < 5 ? "max-w-4xl" : undefined}>
        <TableHead>
          {places && <Th figure>Place</Th>}
          <Th>Pupil</Th>
          {columns.map(subject => (
            <Th key={subject.id} figure from="md">
              <span aria-hidden title={subject.name}>{subject.code ?? subject.name}</span>
              <span className="sr-only">{subject.name}</span>
            </Th>
          ))}
          {marks && <Th figure>Average</Th>}
        </TableHead>
        <tbody>
          {sorted.map(({ pupil, average }) => (
            <Tr key={pupil.enrollmentId}>
              {places && <Td figure>{places.get(pupil.enrollmentId) ?? NONE}</Td>}
              <RowName>
                <TextLink href={`/pupils/${pupil.studentId}/results`}>{fullName(pupil)}</TextLink>
                {pupil.endedOn && pupil.endedOn <= term.endsOn && <span className="block text-base text-muted-foreground">Left the class during the term</span>}
              </RowName>
              {columns.map((subject) => {
                const result = at(pupil.enrollmentId, subject);
                const level = levelNamed(result?.overallLevel ?? null);
                const mark = result?.meanScore ?? null;
                return (
                  <Td key={subject.id} figure from="md">
                    {(mark !== null || !level) && shown(mark)}
                    {level && (
                      <span className={mark === null ? undefined : "block text-base text-muted-foreground"}>
                        <span aria-hidden>{level.letters}</span>
                        <span className="sr-only">{level.name}</span>
                      </span>
                    )}
                  </Td>
                );
              })}
              {marks && <Td figure className="font-semibold">{shown(average)}</Td>}
            </Tr>
          ))}
        </tbody>
        {marks && (
          <tfoot>
            <Tr>
              {places && <Td />}
              <RowName className="font-semibold">Class average</RowName>
              {columns.map(subject => (
                <Td key={subject.id} figure from="md">{shown(averageOf(roll.map(pupil => at(pupil.enrollmentId, subject)?.meanScore)))}</Td>
              ))}
              <Td figure className="font-semibold">{shown(averageOf(rows.map(row => row.average === null ? null : String(row.average))))}</Td>
            </Tr>
          </tfoot>
        )}
      </Table>
      <Key subjects={columns} levels={results.some(one => one.overallLevel)} />
    </div>
  );
}

/** What the short headings and the letters stand for. */
function Key({ subjects, levels }: { subjects: Subject[]; levels: boolean }) {
  return (
    <div className="space-y-1 text-base text-muted-foreground">
      <p className="hidden md:block">{subjects.filter(subject => subject.code).map(subject => `${subject.code} ${subject.name}`).join(", ")}</p>
      {levels && <p className="hidden md:block">{LEVELS.toReversed().map(({ letters, name }) => `${letters} ${name}`).join(", ")}</p>}
      <p className="md:hidden">Open a pupil to see each subject.</p>
    </div>
  );
}
