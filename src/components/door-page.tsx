import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { PageTitle } from "./page-states";

/** The narrow page for whoever is not inside yet: signing in, a new password, an invitation, a document to check. */
export function DoorPage({ title, wide = false, children }: {
  title: string;
  /** For something to read rather than to fill in. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <main className="min-h-dvh border-t-8 border-primary px-5 py-12 sm:py-20">
      <div className={cn("mx-auto space-y-5", wide ? "max-w-2xl" : "max-w-md")}>
        <PageTitle>{title}</PageTitle>
        {children}
      </div>
    </main>
  );
}
