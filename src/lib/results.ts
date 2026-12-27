import { queryOptions } from "@tanstack/react-query";

import { answer } from "./api/answer";
import { api } from "./api/client";
import type { paths } from "./api/schema";
import { type Assessment, RESULTS } from "./marks";

/** One pupil's result in one subject for a term, as it was last worked out. */
export type Result = paths["/term-results"]["get"]["responses"][200]["content"]["application/json"][number];
export type Placed = paths["/merit-list"]["get"]["responses"][200]["content"]["application/json"][number];

type Rule = NonNullable<paths["/term-results/compute"]["post"]["requestBody"]["content"]["application/json"]["levelReduction"]>;

/** How the levels of a subject's strands become one. Never an average: two levels apart is not the one between. */
export const RULES: Record<Rule, string> = {
  mode_ties_low: "Most common, ties go down",
  mode_ties_high: "Most common, ties go up",
  lowest: "The lowest",
};

export const resultsIn = (termId: string, of: { streamId: string } | { enrollmentId: string }) => queryOptions({
  queryKey: [...RESULTS, "term", termId, of],
  queryFn: () => answer(api.GET("/term-results", { params: { query: { termId, ...of } } })),
});

/** A class or a whole grade in order. Refused at a school that does not publish positions. */
export const orderOf = (termId: string, of: { streamId: string } | { gradeLevelId: string }) => queryOptions({
  queryKey: [...RESULTS, "order", termId, of],
  queryFn: () => answer(api.GET("/merit-list", { params: { query: { termId, ...of } } })),
});

/** The average of a pupil's subjects, or null while none of them has a mark. The same sum as the API's order goes by. */
export function averageOf(means: (string | null | undefined)[]): number | null {
  const marks = means.flatMap(mean => mean ?? []).map(Number);
  return marks.length > 0 ? Math.round(marks.reduce((sum, mark) => sum + mark, 0) / marks.length * 100) / 100 : null;
}

/** Marks out of a hundred, all as long as each other so that a column of them lines up. */
export const outOf100 = (mean: string | number) => Number(mean).toFixed(2);

/** Assessments that were finished after these results were worked out, so are not in them. */
export function finishedSince(results: Pick<Result, "computedAt">[], assessments: Assessment[]): Assessment[] {
  const oldest = Math.min(...results.map(result => Date.parse(result.computedAt)));
  return assessments.filter(one => one.publishedAt && Date.parse(one.publishedAt) > oldest);
}
