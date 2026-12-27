import { queryOptions, useQueryClient } from "@tanstack/react-query";

import { answer } from "./api/answer";
import { api } from "./api/client";
import type { paths } from "./api/schema";
import type { SchoolClass, SchoolShape, Term } from "./school";

const CERTIFICATES = ["certificates"] as const;

export type Certificate = paths["/transition-certificates"]["get"]["responses"][200]["content"]["application/json"][number];

export const certificatesIn = (termId: string) => queryOptions({
  queryKey: [...CERTIFICATES, termId],
  queryFn: () => answer(api.GET("/transition-certificates", { params: { query: { termId } } })),
});

export function useCertificatesChanged() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: CERTIFICATES });
}

/** To open in a tab of its own, and print. */
export const certificateFile = (id: string) => `/api/transition-certificates/${id}/pdf`;

/** The grades a certificate is for: the last of primary school, and the last of junior school. */
const LAST_GRADES = new Set([6, 9]);

/** A class that finishes a school, and the term it finishes in. */
export interface Finishing {
  of: SchoolClass;
  term: Term;
}

/** Newest first. */
export function finishingClasses({ classes, terms }: SchoolShape): Finishing[] {
  return classes
    .filter(one => LAST_GRADES.has(one.gradeLevel.sequence))
    .flatMap((of) => {
      const term = terms.find(one => one.academicYearId === of.academicYearId && one.number === 3);
      return term ? [{ of, term }] : [];
    })
    .toSorted((a, b) => b.term.year - a.term.year);
}
