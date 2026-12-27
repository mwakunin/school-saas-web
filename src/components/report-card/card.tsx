import { Fragment } from "react";

import { levelNamed, LEVELS } from "@/lib/levels";
import type { CardSnapshot } from "@/lib/report-cards";
import { outOf100 } from "@/lib/results";
import { cn } from "@/lib/utils";

import { RowName, Table, TableHead, Td, Th, Tr } from "../ui/table";

interface Area {
  name: string;
  meanScore: number | null;
  overallLevel: string | null;
  /** Absent, like the places in the grade and the strands, where only the subjects are known. */
  streamPosition?: number | null;
  gradePosition?: number | null;
  outOf?: number | null;
  competencies?: CardSnapshot["learningAreas"][number]["competencies"];
}

/** What a report card says, to read here instead of on paper. */
export function Card({ title, snapshot, classTeacherComment, headComment, attendancePresent, attendanceTotal }: {
  title: string;
  snapshot: Pick<CardSnapshot, "learningAreas" | "showsPositions">;
  classTeacherComment: string | null;
  headComment: string | null;
  attendancePresent: number | null;
  attendanceTotal: number | null;
}) {
  return (
    <div className="max-w-2xl space-y-4">
      <SubjectTable caption={title} areas={snapshot.learningAreas} places={snapshot.showsPositions} />
      {attendancePresent !== null && attendanceTotal !== null && <p>{`Present ${attendancePresent} of ${attendanceTotal} days.`}</p>}
      <Said by="Class teacher" words={classTeacherComment} />
      <Said by="Head" words={headComment} />
    </div>
  );
}

/** A term's subjects, each with its strands under it, for the columns that have something in them. */
export function SubjectTable({ caption, areas, places: published = true }: { caption: string; areas: Area[]; places?: boolean }) {
  const marks = areas.some(area => area.meanScore !== null);
  const places = published && areas.some(area => area.streamPosition);
  const said = areas.flatMap(area => [area.overallLevel, ...(area.competencies ?? []).map(strand => strand.level)]);
  const levels = LEVELS.filter(({ level }) => said.includes(level));
  return (
    <div className="max-w-2xl space-y-2">
      <Table caption={caption}>
        <TableHead>
          <Th>Subject</Th>
          {marks && <Th figure>Mark</Th>}
          {places && <Th figure>Place</Th>}
          {levels.length > 0 && <Th>Level</Th>}
        </TableHead>
        <tbody>
          {areas.map(({ name, meanScore, overallLevel, streamPosition, gradePosition, outOf, competencies: strands = [] }) => {
            const joined = strands.length > 0 && "border-b-0";
            return (
              <Fragment key={name}>
                <Tr>
                  <RowName className={cn(joined)}>{name}</RowName>
                  {marks && <Td figure className={cn(joined)}>{meanScore !== null && outOf100(meanScore)}</Td>}
                  {places && (
                    <Td figure className={cn(joined)}>
                      {streamPosition && `${streamPosition} of ${outOf}`}
                      {gradePosition && <span className="block text-base text-muted-foreground">{`${gradePosition} in grade`}</span>}
                    </Td>
                  )}
                  {levels.length > 0 && <Td className={cn(joined)}><LevelName level={overallLevel} /></Td>}
                </Tr>
                {strands.map(({ code, title, level }, at) => {
                  const last = cn("py-1 text-base text-muted-foreground", at === strands.length - 1 ? "pb-2.5" : "border-b-0");
                  return (
                    <Tr key={`${code} ${title}`}>
                      <RowName colSpan={1 + Number(marks) + Number(places)} className={cn(last, "pl-5 sm:pl-7")}>{[code, title].filter(Boolean).join(" ")}</RowName>
                      <Td className={last}><LevelName level={level} /></Td>
                    </Tr>
                  );
                })}
              </Fragment>
            );
          })}
        </tbody>
      </Table>
      {levels.length > 0 && <p aria-hidden className="text-base text-muted-foreground sm:hidden">{levels.map(({ letters, name }) => `${letters} ${name}`).join(", ")}</p>}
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
