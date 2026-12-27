"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import type { ReactNode } from "react";

import { DoorPage } from "@/components/door-page";
import { Waiting } from "@/components/page-states";
import { SignOut } from "@/components/sign-out";
import { allSchools } from "@/lib/platform";
import { useDoor } from "@/lib/use-door";

const START = "/platform";

/** For whoever runs the system for every school. Not a role inside one, so these pages stand apart from a school's. */
export default function PlatformLayout({ children }: { children: ReactNode }) {
  const schools = useQuery(allSchools);
  const status = useDoor(schools.error);

  if (status === 401)
    return null;
  if (status === 403) {
    return (
      <DoorPage title="Not one of your pages">
        <p>This is for whoever runs the system for all the schools. To open your own school, go to the address it gave you.</p>
        <SignOut back={START} />
      </DoorPage>
    );
  }
  if (!schools.data)
    return <DoorPage title="Schools"><Waiting query={schools} /></DoorPage>;
  return (
    <>
      <header className="bg-primary text-primary-foreground">
        <a href="#page" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:bg-background focus:px-4 focus:py-2 focus:text-foreground">
          Skip to the page
        </a>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-5 py-4">
          <Link href={START} className="flex min-h-11 items-center text-lg font-bold focus-visible:outline-primary-foreground">All schools</Link>
          <SignOut onCover back={START} />
        </div>
      </header>
      <main id="page" className="mx-auto max-w-6xl space-y-6 px-5 pb-16 pt-8">{children}</main>
    </>
  );
}
