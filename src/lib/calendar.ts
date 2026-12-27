import { answer, unlessThere } from "./api/answer";
import { api } from "./api/client";
import type { SchoolClass } from "./school";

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

/** Something wrong with a term's days, and which of the two it is said under. */
export interface TermProblem {
  day: "startsOn" | "endsOn";
  says: string;
}

/** What is wrong with a year's term dates, by term number. */
export function termProblems(terms: TermDates[]): Map<number, TermProblem> {
  const problems = new Map<number, TermProblem>();
  for (const [index, term] of terms.entries()) {
    const before = terms[index - 1];
    if (!term.startsOn)
      problems.set(term.number, { day: "startsOn", says: "Choose the first day." });
    else if (!term.endsOn)
      problems.set(term.number, { day: "endsOn", says: "Choose the last day." });
    else if (term.endsOn <= term.startsOn)
      problems.set(term.number, { day: "endsOn", says: "The last day has to be after the first." });
    else if (before && term.startsOn <= before.endsOn)
      problems.set(term.number, { day: "startsOn", says: `Term ${term.number} starts before term ${before.number} ends.` });
  }
  return problems;
}

/**
 * Sets a new year up beside the one that is running. Safe to start again if it
 * stops half way. A term or class that is there already is left alone, and
 * named in `kept` if it is not as it was asked for here.
 */
export async function openYear({ year, terms, classes }: {
  year: number;
  terms: TermDates[];
  classes: Pick<SchoolClass, "gradeLevelId" | "stream" | "name" | "classTeacherId">[];
}): Promise<{ id: string; kept: string[] }> {
  await unlessThere(answer(api.POST("/academic-years", { body: { year } })));
  const years = await answer(api.GET("/academic-years"));
  const academicYearId = years.find(one => one.year === year)!.id;
  const oldTerms: typeof terms = [];
  for (const term of terms) {
    if (!await unlessThere(answer(api.POST("/terms", { body: { academicYearId, ...term } }))))
      oldTerms.push(term);
  }
  const oldClasses: typeof classes = [];
  for (const one of classes) {
    const { gradeLevelId, stream, classTeacherId } = one;
    if (!await unlessThere(answer(api.POST("/streams", { body: { academicYearId, gradeLevelId, name: stream, classTeacherId: classTeacherId ?? undefined } }))))
      oldClasses.push(one);
  }

  const termsThere = oldTerms.length > 0 ? await answer(api.GET("/terms", { params: { query: { academicYearId } } })) : [];
  const classesThere = oldClasses.length > 0 ? await answer(api.GET("/streams")) : [];
  return {
    id: academicYearId,
    kept: [
      ...oldTerms
        .filter(term => termsThere.some(one => one.number === term.number && (one.startsOn !== term.startsOn || one.endsOn !== term.endsOn)))
        .map(term => `Term ${term.number}`),
      ...oldClasses
        .filter(asked => classesThere.some(one =>
          one.academicYearId === academicYearId && one.gradeLevelId === asked.gradeLevelId && one.name === asked.stream && one.classTeacherId !== asked.classTeacherId))
        .map(asked => asked.name),
    ],
  };
}
