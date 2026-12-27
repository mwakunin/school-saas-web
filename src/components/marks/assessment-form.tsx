import { useState } from "react";

import type { Subject } from "@/lib/curriculum";
import { type Kind, KINDS } from "@/lib/marks";

import { Choice, TextField } from "../field";
import { FormCard } from "../form-card";

export interface SetUp {
  learningAreaId: string;
  title: string;
  kind: Kind;
  /** Null where each strand gets a level instead of a mark. */
  maxScore: number | null;
  /** Null for levels too, which are never averaged. */
  weight: number | null;
  administeredOn: string | null;
}

/** How an assessment is set up. For a new one, and to put one right. */
export function AssessmentForm({ title, action, start, subjects, fixed, pending, error, unsure, onSubmit, onCancel }: {
  title: string;
  action: string;
  start: SetUp;
  /** To choose from, for a new one. */
  subjects?: Subject[];
  /** It has marks or levels already, so it stays the kind that has them. */
  fixed?: boolean;
  pending: boolean;
  error: unknown;
  unsure?: string;
  onSubmit: (typed: SetUp) => void;
  onCancel: () => void;
}) {
  const [learningAreaId, setSubject] = useState(start.learningAreaId);
  const [name, setName] = useState(start.title);
  const [kind, setKind] = useState(start.kind);
  const [levels, setLevels] = useState(start.maxScore === null);
  const [total, setTotal] = useState(start.maxScore === null ? "100" : String(start.maxScore));
  const [weight, setWeight] = useState(start.weight === null ? "" : String(start.weight));
  const [on, setOn] = useState(start.administeredOn ?? "");

  const subjectProblem = learningAreaId ? null : "Choose the subject.";
  const nameProblem = name.trim() ? null : "Type what it is called.";
  const totalProblem = levels || (/^\d{1,4}$/.test(total.trim()) && Number(total) >= 1 && Number(total) <= 1000) ? null : "Type a whole number up to 1000.";
  const weightProblem = levels || !weight.trim() || (/^\d{1,3}(?:\.\d{1,2})?$/.test(weight.trim()) && Number(weight) > 0 && Number(weight) <= 100) ? null : "Type a number up to 100, or leave it empty.";

  return (
    <FormCard
      title={title}
      action={action}
      pending={pending}
      ready={!subjectProblem && !nameProblem && !totalProblem && !weightProblem}
      error={error}
      unsure={unsure}
      onSubmit={() => onSubmit({
        learningAreaId,
        title: name.trim(),
        kind,
        maxScore: levels ? null : Number(total),
        weight: levels || !weight.trim() ? null : Number(weight),
        administeredOn: on || null,
      })}
      onCancel={onCancel}
    >
      {tried => (
        <>
          {subjects && (
            <Choice label="Subject" value={learningAreaId} onChange={e => setSubject(e.target.value)} problem={tried && subjectProblem}>
              <option value="">Choose</option>
              {subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
            </Choice>
          )}
          <Choice
            label="Kind"
            value={kind}
            onChange={(event) => {
              const next = event.target.value as Kind;
              setKind(next);
              if (!fixed && (next === "observation" || kind === "observation"))
                setLevels(next === "observation");
            }}
          >
            {Object.entries(KINDS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Choice>
          <TextField label="Name" hint="Such as Opener Exam, or Project 2" autoComplete="off" maxLength={200} value={name} onChange={e => setName(e.target.value)} problem={tried && nameProblem} />
          <Choice
            label="Pupils get"
            hint={fixed ? "This stays as it is, because some have theirs already." : undefined}
            disabled={fixed}
            value={levels ? "levels" : "marks"}
            onChange={e => setLevels(e.target.value === "levels")}
          >
            <option value="marks">A mark out of a total</option>
            <option value="levels">A level for each sub-strand</option>
          </Choice>
          {!levels && (
            <>
              <TextField label="Out of" inputMode="numeric" autoComplete="off" className="max-w-28" value={total} onChange={e => setTotal(e.target.value)} problem={tried && totalProblem} />
              <TextField
                label="Weight"
                hint="Leave it empty if everything counts the same. One with 2 counts twice as much as one with 1."
                inputMode="decimal"
                autoComplete="off"
                className="max-w-28"
                value={weight}
                onChange={e => setWeight(e.target.value)}
                problem={tried && weightProblem}
              />
            </>
          )}
          <TextField label="Day" type="date" className="max-w-60" value={on} onChange={e => setOn(e.target.value)} />
        </>
      )}
    </FormCard>
  );
}
