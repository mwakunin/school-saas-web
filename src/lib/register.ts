import { queryOptions, useQueryClient } from "@tanstack/react-query";

import { answer } from "./api/answer";
import { api } from "./api/client";
import type { paths } from "./api/schema";
import { MONEY } from "./queries";

/** The register and one pupil's record. `pupilsMatching` is under it too. */
export const PUPILS = ["pupils"] as const;
export const PARENTS = ["parents"] as const;

export type Listed = paths["/students"]["get"]["responses"][200]["content"]["application/json"]["students"][number];
export type Pupil = paths["/students/{id}"]["get"]["responses"][200]["content"]["application/json"];
/** A parent as one child's record shows them. */
export type PupilParent = Pupil["guardians"][number];
export type Parent = paths["/guardians/{id}"]["get"]["responses"][200]["content"]["application/json"];
export type Status = "active" | "transferred_out" | "graduated" | "withdrawn" | "deceased";

export const PAGE = 50;

export const register = ({ q, streamId, status, offset }: { q: string; streamId?: string; status: Status | "all"; offset: number }) => queryOptions({
  queryKey: [...PUPILS, "register", q, streamId, status, offset],
  queryFn: () => answer(api.GET("/students", {
    params: {
      query: {
        q: q || undefined,
        streamId,
        status: status === "all" ? undefined : status,
        includeExited: status === "all" ? "true" : undefined,
        limit: PAGE,
        offset,
      },
    },
  })),
});

/** Everybody in one class now. */
export const inClass = (streamId: string) => queryOptions({
  queryKey: [...PUPILS, "class", streamId],
  queryFn: async () => (await answer(api.GET("/students", { params: { query: { streamId, limit: 200 } } }))).students,
  enabled: Boolean(streamId),
});

export const pupilOf = (id: string) => queryOptions({
  queryKey: [...PUPILS, "record", id],
  queryFn: () => answer(api.GET("/students/{id}", { params: { path: { id } } })),
});

/** Parents by part of a name, or by a phone number however it is typed. The first hundred. */
export const parentsMatching = (q: string) => queryOptions({
  queryKey: [...PARENTS, "matching", q],
  queryFn: () => answer(api.GET("/guardians", {
    params: { query: /^\+?[\d\s]{4,}$/.test(q) ? { phone: q } : { q: q || undefined } },
  })),
});

export const parentOf = (id: string) => queryOptions({
  queryKey: [...PARENTS, "record", id],
  queryFn: () => answer(api.GET("/guardians/{id}", { params: { path: { id } } })),
});

/** The writes to who a child's parents are. Their forms wait for each other. */
export const CHANGING_PARENTS = ["changing a child's parents"] as const;

/** What to do after a change to a pupil or a parent: their names and classes are on the money pages too. */
export function useRegisterChanged() {
  const client = useQueryClient();
  return () => Promise.all([PUPILS, PARENTS, MONEY].map(queryKey => client.invalidateQueries({ queryKey })));
}

export const fullName = ({ givenName, middleNames, familyName }: { givenName: string; middleNames?: string | null; familyName: string }) =>
  [givenName, middleNames, familyName].filter(Boolean).join(" ");

/** Why somebody is not here any more, as a choice to make. */
export const LEAVING: Record<Exclude<Status, "active">, string> = {
  transferred_out: "Moved to another school",
  graduated: "Finished here",
  withdrawn: "Withdrawn by the family",
  deceased: "Died",
};
