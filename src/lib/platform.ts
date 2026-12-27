import { queryOptions, useQueryClient } from "@tanstack/react-query";

import { answer } from "./api/answer";
import { api } from "./api/client";
import type { paths } from "./api/schema";
import { ME } from "./me";

export type School = paths["/superadmin/schools"]["get"]["responses"][200]["content"]["application/json"][number];
export type NewSchool = NonNullable<paths["/superadmin/schools"]["post"]["requestBody"]>["content"]["application/json"];
export type NextStatus = NonNullable<paths["/superadmin/schools/{id}/status"]["patch"]["requestBody"]>["content"]["application/json"]["status"];

/** Every school there is. It answers only whoever runs the system, so it is also how these pages know who that is. */
export const allSchools = queryOptions({
  queryKey: [...ME, "schools"],
  queryFn: () => answer(api.GET("/superadmin/schools")),
});

/** For the list to have a school that was added just now, also when it cannot be asked for again. */
export function useSchoolAdded() {
  const client = useQueryClient();
  return (school: School) => {
    client.setQueryData(allSchools.queryKey, all => all && [...all.filter(one => one.id !== school.id), school]);
    return client.invalidateQueries({ queryKey: allSchools.queryKey });
  };
}

export function useSchoolsChanged() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: allSchools.queryKey });
}

export const STATUS = {
  trial: { name: "On trial", look: "waiting" },
  active: { name: "Active", look: "done" },
  suspended: { name: "Suspended", look: "problem" },
  demo: { name: "Demo", look: "plain" },
} as const;

export const statusOf = (school: School) => STATUS[school.status as keyof typeof STATUS] ?? { name: school.status, look: "plain" as const };

/** Where a school signs in: its own name in front of the address these pages are at. */
export const hostOf = (subdomain: string) => `${subdomain}.${window.location.host}`;
export const addressOf = (subdomain: string) => `${window.location.protocol}//${hostOf(subdomain)}`;

/** "St Mary's Academy" as "st-marys-academy", for somebody to shorten. */
export function subdomainFor(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036F'’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 63)
    .replace(/^-|-$/g, "");
}

/** What is wrong with a school's address, if anything. The API knows the few names that are taken by us. */
export function subdomainProblem(typed: string): string | null {
  return /^[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/.test(typed)
    ? null
    : "Use small letters, numbers and hyphens, with no hyphen at either end.";
}
