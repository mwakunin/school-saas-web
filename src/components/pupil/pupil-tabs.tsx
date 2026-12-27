"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useMe } from "@/lib/me";
import type { Role } from "@/lib/places";
import { cn } from "@/lib/utils";

const TABS: { to: string; label: string; roles: Role[] }[] = [
  { to: "", label: "Account", roles: ["admin", "bursar"] },
  { to: "/record", label: "Record", roles: ["admin", "bursar", "teacher"] },
  { to: "/results", label: "Results", roles: ["admin", "bursar", "teacher"] },
];

/** The pages of one pupil, for the ones this person may open. */
export function PupilTabs({ id }: { id: string }) {
  const path = usePathname();
  const roles = useMe().data?.roles ?? [];
  return (
    <nav aria-label="This pupil">
      <ul className="flex flex-wrap gap-x-5">
        {TABS.filter(tab => tab.roles.some(role => roles.includes(role))).map(({ to, label }) => {
          const href = `/pupils/${id}${to}`;
          const here = path === href;
          return (
            <li key={label}>
              <Link
                href={href}
                aria-current={here ? "page" : undefined}
                className={cn("flex min-h-11 items-center border-b-3", here ? "border-primary font-semibold" : "border-transparent text-primary hover:border-border")}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
