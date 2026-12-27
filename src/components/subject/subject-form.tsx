import { useState } from "react";

import type { Subject } from "@/lib/curriculum";
import type { Grade } from "@/lib/school";

import { Choice, TextField, Tick } from "../field";
import { FormCard } from "../form-card";

type Typed = Pick<Subject, "name" | "code" | "gradeLevelId" | "isCore" | "sequence">;

/** A subject's name and where it is taught. For a new one and for one that exists. */
export function SubjectForm({ title, action, start, grades, pending, error, onSubmit, onCancel }: {
  title: string;
  action: string;
  start: Typed;
  grades: Grade[];
  pending: boolean;
  error: unknown;
  onSubmit: (typed: Typed) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(start.name);
  const [code, setCode] = useState(start.code ?? "");
  const [gradeLevelId, setGrade] = useState(start.gradeLevelId ?? "");
  const [optional, setOptional] = useState(!start.isCore);
  const [place, setPlace] = useState(String(start.sequence));
  const nameProblem = name.trim() ? null : "Type the name of the subject.";
  const placeProblem = /^\d{1,4}$/.test(place.trim()) ? null : "Type a whole number, such as 10.";

  return (
    <FormCard
      title={title}
      action={action}
      pending={pending}
      ready={!nameProblem && !placeProblem}
      error={error}
      onSubmit={() => onSubmit({
        name: name.trim(),
        code: code.trim() || null,
        gradeLevelId: gradeLevelId || null,
        isCore: !optional,
        sequence: Number(place),
      })}
      onCancel={onCancel}
    >
      {tried => (
        <>
          <TextField label="Name" autoComplete="off" maxLength={100} value={name} onChange={e => setName(e.target.value)} problem={tried && nameProblem} />
          <TextField label="Short name" hint="Such as MATH, if you use one" autoComplete="off" maxLength={20} value={code} onChange={e => setCode(e.target.value)} />
          <Choice label="Taught in" value={gradeLevelId} onChange={e => setGrade(e.target.value)}>
            <option value="">More than one grade</option>
            {grades.map(grade => <option key={grade.id} value={grade.id}>{`${grade.name} only`}</option>)}
          </Choice>
          <TextField
            label="Place on the report card"
            hint="The lowest number comes first"
            inputMode="numeric"
            autoComplete="off"
            className="max-w-28"
            value={place}
            onChange={e => setPlace(e.target.value)}
            problem={tried && placeProblem}
          />
          <Tick label="Only some pupils take it" checked={optional} onChange={e => setOptional(e.target.checked)} />
        </>
      )}
    </FormCard>
  );
}
