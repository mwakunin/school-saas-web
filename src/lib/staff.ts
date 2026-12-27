import { queryOptions } from "@tanstack/react-query";

import { answer } from "./api/answer";
import { api } from "./api/client";
import type { paths } from "./api/schema";
import type { Role } from "./places";

export const STAFF = ["staff"] as const;

export type Member = paths["/memberships"]["get"]["responses"][200]["content"]["application/json"][number];
export type Invitation = paths["/invitations"]["get"]["responses"][200]["content"]["application/json"][number];
export type StaffRole = Invitation["role"];

/** The API says admin. A school says head. */
export const ROLES: Record<Role, string> = {
  admin: "Head",
  bursar: "Bursar",
  teacher: "Teacher",
  guardian: "Parent",
};

export const ROLE_HINTS: Record<StaffRole, string> = {
  admin: "Everything, including staff, terms and the M-Pesa number",
  bursar: "Fees, payments, reminders and the register",
  teacher: "Pupils, marks and results, and no money",
};

/** Everybody who works here or has, by name. A person with two roles is here twice. Only the head may ask. */
export const members = queryOptions({
  queryKey: [...STAFF, "members"],
  queryFn: async () => {
    const all = await answer(api.GET("/memberships", { params: { query: { includeInactive: "true" } } }));
    return all.filter(member => member.role !== "guardian");
  },
});

/** Who can be put in charge of a class: anybody who works here now, once. */
export function teachersAmong(all: Member[]): { id: string; name: string }[] {
  const names = new Map(all.filter(member => member.isActive).map(member => [member.userId, member.name ?? member.email ?? "No name"]));
  return [...names].map(([id, name]) => ({ id, name }));
}
