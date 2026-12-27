"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { Classes } from "@/components/calendar/classes";
import { OpenYear } from "@/components/calendar/open-year";
import { Terms } from "@/components/calendar/terms";
import { Choice } from "@/components/field";
import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { Button } from "@/components/ui/button";
import { schoolShape } from "@/lib/school";
import { members } from "@/lib/staff";
import { useKept } from "@/lib/use-kept";

export default function Calendar() {
  const shape = useQuery(schoolShape);
  const staff = useQuery(members);
  const [chosen, choose] = useKept("year");
  const [opening, setOpening] = useState(false);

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
        {!opening && <Button variant="plain" onClick={() => setOpening(true)}>{`Set up ${next}`}</Button>}
      </div>

      {opening && (
        <OpenYear
          year={next}
          terms={terms.filter(term => term.academicYearId === years[0]?.id)}
          classes={classes.filter(one => one.academicYearId === years[0]?.id)}
          staff={staff.data}
          onDone={(id) => {
            setOpening(false);
            choose(id);
          }}
          onCancel={() => setOpening(false)}
        />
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
