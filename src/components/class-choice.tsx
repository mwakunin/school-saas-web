import type { SelectHTMLAttributes } from "react";

import type { SchoolClass } from "@/lib/school";

import { Choice } from "./field";

/** Classes to choose from, a year at a time when there is more than one. */
export function ClassChoice({ classes, none, ...rest }: Omit<SelectHTMLAttributes<HTMLSelectElement>, "children"> & {
  label?: string;
  problem?: string | null | false;
  classes: SchoolClass[];
  /** What choosing nothing is called, when that is allowed. */
  none?: string;
}) {
  const years = [...new Set(classes.map(one => one.year))].toSorted((a, b) => b - a);
  const options = (year: number) => classes.filter(one => one.year === year).map(one => <option key={one.id} value={one.id}>{one.name}</option>);
  return (
    <Choice label="Class" {...rest}>
      {none !== undefined && <option value="">{none}</option>}
      {years.length > 1 ? years.map(year => <optgroup key={year} label={String(year)}>{options(year)}</optgroup>) : years.flatMap(options)}
    </Choice>
  );
}

/** The current year's classes and any later one's: where a pupil can be put. */
export function classesToJoin({ years, classes }: { years: { year: number; isCurrent: boolean }[]; classes: SchoolClass[] }) {
  const now = years.find(year => year.isCurrent)?.year ?? 0;
  return classes.filter(one => one.year >= now);
}
