import { queryOptions } from "@tanstack/react-query";

import { answer } from "./api/answer";
import { api } from "./api/client";
import type { paths } from "./api/schema";

/** The school's years, terms, grades and classes. A write to any of them names `SCHOOL`. */
export const SCHOOL = ["school"] as const;

type Listed<Path extends "/academic-years" | "/terms" | "/grade-levels" | "/streams"> =
  paths[Path]["get"]["responses"][200]["content"]["application/json"][number];

export type Year = Listed<"/academic-years">;
export type Grade = Listed<"/grade-levels">;
export interface Term extends Listed<"/terms"> {
  year: number;
  /** "Term 2, 2026" */
  name: string;
}
export interface SchoolClass extends Omit<Listed<"/streams">, "name"> {
  year: number;
  /** "Grade 4 Blue" */
  name: string;
  /** "Blue" */
  stream: string;
}

/** Everything a page needs to say "Term 2, 2026" or "Grade 4 Blue": newest terms first, classes from the lowest grade up. */
export const schoolShape = queryOptions({
  queryKey: [...SCHOOL, "shape"],
  staleTime: 5 * 60_000,
  queryFn: async () => {
    const [years, terms, grades, streams] = await Promise.all([
      answer(api.GET("/academic-years")),
      answer(api.GET("/terms")),
      answer(api.GET("/grade-levels")),
      answer(api.GET("/streams")),
    ]);
    const yearOf = new Map(years.map(year => [year.id, year.year]));
    return {
      years: years.toSorted((a, b) => b.year - a.year),
      grades: grades.toSorted((a, b) => a.sequence - b.sequence),
      terms: terms
        .map((term): Term => {
          const year = yearOf.get(term.academicYearId) ?? 0;
          return { ...term, year, name: `Term ${term.number}, ${year}` };
        })
        .toSorted((a, b) => b.year - a.year || b.number - a.number),
      classes: streams
        .map(({ name, ...stream }): SchoolClass => ({
          ...stream,
          stream: name,
          name: `${stream.gradeLevel.name} ${name}`,
          year: yearOf.get(stream.academicYearId) ?? 0,
        }))
        .toSorted((a, b) => a.gradeLevel.sequence - b.gradeLevel.sequence || a.stream.localeCompare(b.stream)),
    };
  },
});

export type SchoolShape = Awaited<ReturnType<NonNullable<typeof schoolShape.queryFn>>>;

export type SchoolDetails = paths["/school"]["get"]["responses"][200]["content"]["application/json"];

/** What is printed about the school, and whether it publishes positions. */
export const schoolDetails = queryOptions({
  queryKey: [...SCHOOL, "details"],
  queryFn: () => answer(api.GET("/school")),
});

/** The term the school is in. Failing that the newest, so a page still has something to show. */
export const termNow = (terms: Term[]) => terms.find(term => term.isCurrent) ?? terms[0];

/** This year's classes, or a given year's. */
export function classesIn({ classes, years }: SchoolShape, yearId = years.find(year => year.isCurrent)?.id ?? years[0]?.id) {
  return classes.filter(one => one.academicYearId === yearId);
}

/** The class somebody is the class teacher of, or the first. */
export const ownClass = (classes: SchoolClass[], userId: string | undefined): SchoolClass | undefined =>
  classes.find(one => one.classTeacherId !== null && one.classTeacherId === userId) ?? classes[0];

export const STAY = { day: "Day pupils", boarder: "Boarders" } as const;
export type Stay = keyof typeof STAY;
