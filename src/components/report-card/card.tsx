import { levelNamed } from "@/lib/levels";
import type { CardSnapshot } from "@/lib/report-cards";
import { outOf100 } from "@/lib/results";

import { RowName, Table, TableHead, Td, Th, Tr } from "../ui/table";

/** What a report card says, to read here instead of on paper. */
export function Card({ title, snapshot, classTeacherComment, headComment, attendancePresent, attendanceTotal }: {
  title: string;
  snapshot: CardSnapshot;
  classTeacherComment: string | null;
  headComment: string | null;
  attendancePresent: number | null;
  attendanceTotal: number | null;
}) {
  const { learningAreas, showsPositions } = snapshot;
  const levels = learningAreas.some(area => area.overallLevel);
  const places = showsPositions && learningAreas.some(area => area.streamPosition);
  return (
    <div className="max-w-2xl space-y-4">
      <Table caption={title}>
        <TableHead>
          <Th>Subject</Th>
          <Th figure>Mark</Th>
          {places && <Th figure>Place</Th>}
          {levels && <Th>Level</Th>}
        </TableHead>
        <tbody>
          {learningAreas.map(area => (
            <Tr key={area.name}>
              <RowName>
                {area.name}
                {area.competencies.length > 0 && (
                  <ul className="mt-1 text-base text-muted-foreground">
                    {area.competencies.map(({ code, title, level }) => (
                      <li key={`${code} ${title}`}>{`${[code, title].filter(Boolean).join(" ")}: ${levelNamed(level)?.name.toLowerCase()}`}</li>
                    ))}
                  </ul>
                )}
              </RowName>
              <Td figure>{area.meanScore !== null && outOf100(area.meanScore)}</Td>
              {places && <Td figure>{area.streamPosition !== null && `${area.streamPosition} of ${area.outOf}`}</Td>}
              {levels && <Td><LevelName level={area.overallLevel} /></Td>}
            </Tr>
          ))}
        </tbody>
      </Table>
      {attendancePresent !== null && attendanceTotal !== null && <p>{`Present ${attendancePresent} of ${attendanceTotal} days.`}</p>}
      <Said by="Class teacher" words={classTeacherComment} />
      <Said by="Head" words={headComment} />
    </div>
  );
}

/** The letters, with the whole of it for whoever does not see them or does not know them yet. */
export function LevelName({ level }: { level: string | null }) {
  const named = levelNamed(level);
  return named && (
    <>
      <abbr aria-hidden title={named.name} className="no-underline sm:hidden">{named.letters}</abbr>
      <span className="sr-only sm:not-sr-only">{named.name}</span>
    </>
  );
}

const Said = ({ by, words }: { by: string; words: string | null }) => words && (
  <figure className="border-l-4 border-border pl-4">
    <figcaption className="text-base text-muted-foreground">{by}</figcaption>
    <p className="whitespace-pre-line">{words}</p>
  </figure>
);
