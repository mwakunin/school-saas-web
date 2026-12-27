"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { MONEY } from "@/lib/queries";
import { type Grade, SCHOOL, type SchoolClass, type Year } from "@/lib/school";
import { type Member, teachersAmong } from "@/lib/staff";

import { Choice, TextField } from "../field";
import { FormCard } from "../form-card";
import { LinkButton } from "../text-link";
import { Button } from "../ui/button";

interface Typed {
  gradeLevelId: string;
  name: string;
  classTeacherId: string | null;
}

export function Classes({ year, classes, grades, staff }: { year: Year; classes: SchoolClass[]; grades: Grade[]; staff: Member[] }) {
  const client = useQueryClient();
  /** The class being changed, or "new". */
  const [open, setOpen] = useState<string | null>(null);
  const teachers = teachersAmong(staff);
  const nameOf = (id: string | null) => id && (staff.find(member => member.userId === id)?.name ?? "Somebody who has left");
  const without = grades.filter(grade => !classes.some(one => one.gradeLevelId === grade.id));

  const save = useMutation({
    mutationFn: ({ id, typed: { gradeLevelId, name, classTeacherId } }: { id: string | null; typed: Typed }) => id
      ? answer(api.PATCH("/streams/{id}", { params: { path: { id } }, body: { name, classTeacherId } }))
      : answer(api.POST("/streams", { body: { academicYearId: year.id, gradeLevelId, name, classTeacherId: classTeacherId ?? undefined } })),
    onSuccess: () => setOpen(null),
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: SCHOOL }),
      // The front page lists the classes by name.
      client.invalidateQueries({ queryKey: MONEY }),
    ]),
  });
  const show = (id: string | null) => {
    save.reset();
    setOpen(id);
  };

  return (
    <section aria-labelledby="classes" className="space-y-3">
      <h2 id="classes">Classes</h2>
      {classes.length > 0 && (
        <ul className="max-w-2xl divide-y divide-border border-y border-border">
          {classes.map(one => (
            <li key={one.id} className="py-3">
              {open === one.id
                ? (
                    <ClassForm
                      title={`Change ${one.name}`}
                      start={{ gradeLevelId: one.gradeLevelId, name: one.stream, classTeacherId: one.classTeacherId }}
                      teachers={teachers}
                      action="Save"
                      pending={save.isPending}
                      error={save.error}
                      onSubmit={typed => save.mutate({ id: one.id, typed })}
                      onCancel={() => show(null)}
                    />
                  )
                : (
                    <div className="flex items-baseline justify-between gap-x-6">
                      <span className="flex flex-wrap items-baseline gap-x-3">
                        <span className="font-semibold">{one.name}</span>
                        <span className={one.classTeacherId ? undefined : "text-muted-foreground"}>{nameOf(one.classTeacherId) ?? "No class teacher"}</span>
                      </span>
                      <LinkButton onClick={() => show(one.id)}>
                        Change
                        <span className="sr-only">{` ${one.name}`}</span>
                      </LinkButton>
                    </div>
                  )}
            </li>
          ))}
        </ul>
      )}
      {without.length > 0 && <p className="max-w-prose">{`No class yet for ${without.map(grade => grade.name).join(", ")}.`}</p>}
      {open === "new"
        ? (
            <ClassForm
              title={`Add a class to ${year.year}`}
              grades={grades}
              start={{ gradeLevelId: (without[0] ?? grades[0])?.id ?? "", name: "", classTeacherId: null }}
              teachers={teachers}
              action="Add the class"
              pending={save.isPending}
              error={save.error}
              onSubmit={typed => save.mutate({ id: null, typed })}
              onCancel={() => show(null)}
            />
          )
        : <Button variant="plain" onClick={() => show("new")}>Add a class</Button>}
    </section>
  );
}

function ClassForm({ title, start, grades, teachers, action, pending, error, onSubmit, onCancel }: {
  title: string;
  start: Typed;
  /** Given for a new class. One that exists keeps its grade. */
  grades?: Grade[];
  teachers: { id: string; name: string }[];
  action: string;
  pending: boolean;
  error: unknown;
  onSubmit: (typed: Typed) => void;
  onCancel: () => void;
}) {
  const [gradeLevelId, setGrade] = useState(start.gradeLevelId);
  const [name, setName] = useState(start.name);
  const [teacher, setTeacher] = useState(start.classTeacherId && teachers.some(one => one.id === start.classTeacherId) ? start.classTeacherId : "");
  const missing = !name.trim();

  return (
    <FormCard
      title={title}
      action={action}
      pending={pending}
      ready={!missing}
      error={error}
      onSubmit={() => onSubmit({ gradeLevelId, name: name.trim(), classTeacherId: teacher || null })}
      onCancel={onCancel}
    >
      {tried => (
        <>
          {grades && (
            <Choice label="Grade" value={gradeLevelId} onChange={e => setGrade(e.target.value)}>
              {grades.map(grade => <option key={grade.id} value={grade.id}>{grade.name}</option>)}
            </Choice>
          )}
          <TextField
            label="Name of the class"
            hint="Without the grade, such as Blue or East"
            autoComplete="off"
            maxLength={50}
            value={name}
            onChange={e => setName(e.target.value)}
            problem={tried && missing && "Name the class, such as Blue."}
          />
          <Choice label="Class teacher" value={teacher} onChange={e => setTeacher(e.target.value)}>
            <option value="">Nobody yet</option>
            {teachers.map(one => <option key={one.id} value={one.id}>{one.name}</option>)}
          </Choice>
        </>
      )}
    </FormCard>
  );
}
