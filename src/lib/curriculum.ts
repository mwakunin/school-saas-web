import { queryOptions, useQueryClient } from "@tanstack/react-query";

import { answer } from "./api/answer";
import { api } from "./api/client";
import type { paths } from "./api/schema";

export const SUBJECTS = ["subjects"] as const;

/** A learning area. The school's pages call it a subject. */
export type Subject = paths["/learning-areas"]["get"]["responses"][200]["content"]["application/json"][number];

/** Part of a subject, and the parts under it. The API leaves the shape of these to its reader. */
export interface Strand {
  id: string;
  parentId: string | null;
  code: string | null;
  title: string;
  sequence: number;
  /** Came with the starting curriculum, to be replaced by the school. */
  isPlaceholder: boolean;
  children: Strand[];
}

/** All of them, in the order a report card has them. */
export const subjects = queryOptions({
  queryKey: [...SUBJECTS, "all"],
  staleTime: 5 * 60_000,
  queryFn: () => answer(api.GET("/learning-areas", { params: { query: { includeNonCore: "true" } } })),
});

export const subjectOf = (id: string) => queryOptions({
  queryKey: [...SUBJECTS, "one", id],
  queryFn: async () => {
    const { strands, ...subject } = await answer(api.GET("/learning-areas/{id}", { params: { path: { id } } }));
    return { ...subject, strands: strands as Strand[] };
  },
});

export function useSubjectsChanged() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: SUBJECTS });
}

/** The subjects one class has. */
export const taughtIn = (all: Subject[], { gradeLevelId }: { gradeLevelId: string }) =>
  all.filter(subject => !subject.gradeLevelId || subject.gradeLevelId === gradeLevelId);

/** The words of a strand without the mark that says it is only an example. */
export const titleOf = (strand: Pick<Strand, "title">) => strand.title.replace(/\s*\(placeholder\)\s*$/i, "");

/** The place after the last one. */
export const after = (all: { sequence: number }[]) => Math.max(0, ...all.map(one => one.sequence)) + 1;
