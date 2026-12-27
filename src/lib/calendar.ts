import { answer, unlessThere } from "./api/answer";
import { api } from "./api/client";
import type { SchoolClass, Term } from "./school";

export interface TermDates {
  number: number;
  startsOn: string;
  endsOn: string;
}

/** The same weekday some years on: terms open on a Monday every year. */
export function yearsOn(date: string, years: number): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 364 * years);
  return day.toISOString().slice(0, 10);
}

/** What is wrong with a year's term dates, by term number. */
export function termProblems(terms: TermDates[]): Map<number, string> {
  const problems = new Map<number, string>();
  for (const [index, term] of terms.entries()) {
    const before = terms[index - 1];
    if (!term.startsOn || !term.endsOn)
      problems.set(term.number, "Choose both days.");
    else if (term.endsOn <= term.startsOn)
      problems.set(term.number, "The last day has to be after the first.");
    else if (before && term.startsOn <= before.endsOn)
      problems.set(term.number, `This starts before term ${before.number} ends.`);
  }
  return problems;
}

/** Sets a new year up beside the one that is running. Safe to start again if it stops half way. */
export async function openYear({ year, terms, classes }: {
  year: number;
  terms: TermDates[];
  classes: Pick<SchoolClass, "gradeLevelId" | "stream" | "classTeacherId">[];
}): Promise<string> {
  await unlessThere(answer(api.POST("/academic-years", { body: { year } })));
  const years = await answer(api.GET("/academic-years"));
  const academicYearId = years.find(one => one.year === year)!.id;
  for (const term of terms)
    await unlessThere(answer(api.POST("/terms", { body: { academicYearId, ...term } })));
  for (const { gradeLevelId, stream, classTeacherId } of classes) {
    await unlessThere(answer(api.POST("/streams", {
      body: { academicYearId, gradeLevelId, name: stream, classTeacherId: classTeacherId ?? undefined },
    })));
  }
  return academicYearId;
}

/** Moves the school to a term, and to its year with it. */
export async function moveTo(term: Term, yearIsCurrent: boolean): Promise<void> {
  if (!yearIsCurrent)
    await answer(api.PATCH("/academic-years/{id}", { params: { path: { id: term.academicYearId } }, body: { isCurrent: true } }));
  await answer(api.PATCH("/terms/{id}", { params: { path: { id: term.id } }, body: { isCurrent: true } }));
}
