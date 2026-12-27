"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { classOf } from "@/lib/pupil";
import { pupilsMatching } from "@/lib/queries";

import { TextField } from "./field";
import { Problem } from "./page-states";

export interface Picked {
  id: string;
  name: string;
  admissionNumber: string;
}

/** How many fit under the field without burying what comes after them. */
const SHOWN = 8;

/** Finds a pupil by typing, and hands back the one pressed. */
export function PupilPicker({ label, action, busy, onPick }: {
  label: string;
  /** What pressing one does, such as "Match to". The name follows it. */
  action: string;
  busy: boolean;
  onPick: (pupil: Picked) => void;
}) {
  const [text, setText] = useState("");
  const [asked, setAsked] = useState("");

  useEffect(() => {
    const pause = setTimeout(() => setAsked(text.trim()), 250);
    return () => clearTimeout(pause);
  }, [text]);

  const found = useQuery({ ...pupilsMatching(asked), placeholderData: keepPreviousData });
  const students = asked.length >= 2 ? found.data?.students : undefined;
  // The last answer stays up until the next one comes, but it is not about what is typed now.
  const settled = !found.isPlaceholderData;
  const total = found.data?.total ?? 0;

  return (
    <div className="space-y-2">
      <TextField
        label={label}
        hint="A name, or part of an admission number"
        type="search"
        autoComplete="off"
        value={text}
        onChange={e => setText(e.target.value)}
      />
      <Problem error={asked.length >= 2 ? found.error : null} />
      <p role="status" className="sr-only">
        {students && settled && (total === 0 ? "No pupil found" : `${total} found`)}
      </p>
      {settled && students?.length === 0 && <p>{`No pupil matches “${asked}”.`}</p>}
      {students && students.length > 0 && (
        <ul className="divide-y divide-border border border-border bg-background">
          {students.slice(0, SHOWN).map((student) => {
            const name = `${student.givenName} ${student.familyName}`;
            return (
              <li key={student.id}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onPick({ id: student.id, name, admissionNumber: student.admissionNumber })}
                  className="flex min-h-11 w-full flex-wrap items-baseline justify-between gap-x-4 px-3 py-2 text-left hover:bg-muted disabled:opacity-60"
                >
                  <span>
                    <span className="sr-only">{`${action} `}</span>
                    <span className="font-semibold text-primary underline underline-offset-2">{name}</span>
                    {` ${student.admissionNumber}`}
                  </span>
                  <span className="text-muted-foreground">{classOf(student)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {students && settled && total > SHOWN && (
        <p>{`These are the first ${SHOWN} of ${total}. Type more of the name, or the admission number, to find the others.`}</p>
      )}
    </div>
  );
}
