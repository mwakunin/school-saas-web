"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { Classes } from "@/components/calendar/classes";
import { OpenYear } from "@/components/calendar/open-year";
import { Terms } from "@/components/calendar/terms";
import { Choice } from "@/components/field";
import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { type SchoolClass, schoolShape, type Term } from "@/lib/school";
import { members } from "@/lib/staff";
import { useKept } from "@/lib/use-kept";

export default function Calendar() {
  const shape = useQuery(schoolShape);
  const staff = useQuery(members);
  const [chosen, choose] = useKept("year");
  /** The year being set up, and the one it is copied from. Held as they were: half way, the new one is the newest of `shape`. */
  const [opening, setOpening] = useState<{ year: number; terms: Term[]; classes: SchoolClass[] } | null>(null);
  const [opened, setOpened] = useState<{ id: string; kept: string[] } | null>(null);

  if (!shape.data || !staff.data) {
    return (
      <>
        <PageTitle>Terms and classes</PageTitle>
        <Waiting query={shape.data ? staff : shape} />
      </>
    );
  }

  const { years, terms, classes, grades } = shape.data;
  const year = years.find(one => one.id === chosen) ?? years.find(one => one.isCurrent) ?? years[0];
  const next = (years[0]?.year ?? new Date().getFullYear() - 1) + 1;

  return (
    <>
      <Stale query={shape} />
      <PageTitle>Terms and classes</PageTitle>

      <div className="flex flex-wrap items-end gap-3">
        {year && (
          <Choice label="Year" className="min-w-40" value={year.id} onChange={event => choose(event.target.value)}>
            {years.map(one => <option key={one.id} value={one.id}>{one.isCurrent ? `${one.year} (now)` : one.year}</option>)}
          </Choice>
        )}
        {!opening && (
          <Button
            variant="plain"
            onClick={() => {
              setOpened(null);
              setOpening({
                year: next,
                terms: terms.filter(term => term.academicYearId === years[0]?.id),
                classes: classes.filter(one => one.academicYearId === years[0]?.id),
              });
            }}
          >
            {`Set up ${next}`}
          </Button>
        )}
      </div>

      {opening && (
        <OpenYear
          {...opening}
          staff={staff.data}
          onDone={(done) => {
            setOpening(null);
            setOpened(done);
            choose(done.id);
          }}
          onCancel={() => setOpening(null)}
        />
      )}

      {opened && opened.kept.length > 0 && opened.id === year?.id && (
        <Alert role="status">
          {`These were in ${year.year} already, with other days or another class teacher, and stay as they were: ${opened.kept.join(", ")}. Look at them below.`}
        </Alert>
      )}

      {year && (
        // A year's forms belong to it: choosing another closes them.
        <div key={year.id} className="space-y-8">
          <Terms year={year} terms={terms.filter(term => term.academicYearId === year.id).toReversed()} />
          <Classes year={year} classes={classes.filter(one => one.academicYearId === year.id)} grades={grades} staff={staff.data} />
        </div>
      )}
    </>
  );
}
