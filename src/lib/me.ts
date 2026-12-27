import { useQuery } from "@tanstack/react-query";

import { answer } from "./api/answer";
import { api } from "./api/client";
import type { paths } from "./api/schema";

export type Me = paths["/me"]["get"]["responses"][200]["content"]["application/json"];

export const ME = ["me"] as const;

/** Who is signed in, the school's name, and what they are there. */
export function useMe() {
  return useQuery({ queryKey: ME, queryFn: () => answer(api.GET("/me")), staleTime: 5 * 60_000 });
}

/** Whether the person here is the school's head. Some things on shared pages are only the head's to do. */
export function useIsHead(): boolean {
  return useMe().data?.roles.includes("admin") ?? false;
}

/** Whether they keep the register and the money: the head or a bursar. */
export function useIsOffice(): boolean {
  return useMe().data?.roles.some(role => role === "admin" || role === "bursar") ?? false;
}
