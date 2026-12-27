"use client";

import { useMe } from "@/lib/me";
import type { Role } from "@/lib/places";

import { PageTabs } from "../page-tabs";

const TABS: { to: string; label: string; roles: Role[] }[] = [
  { to: "", label: "Account", roles: ["admin", "bursar"] },
  { to: "/record", label: "Record", roles: ["admin", "bursar", "teacher"] },
  { to: "/results", label: "Results", roles: ["admin", "bursar", "teacher"] },
];

/** The pages of one pupil, for the ones this person may open. */
export function PupilTabs({ id }: { id: string }) {
  const roles = useMe().data?.roles ?? [];
  return (
    <PageTabs
      label="This pupil"
      tabs={TABS.filter(tab => tab.roles.some(role => roles.includes(role))).map(({ to, label }) => ({ href: `/pupils/${id}${to}`, label }))}
    />
  );
}
