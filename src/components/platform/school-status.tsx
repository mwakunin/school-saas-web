"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { type NextStatus, type School, statusOf, useSchoolsChanged } from "@/lib/platform";

import { FormCard } from "../form-card";
import { SaveProblem } from "../page-states";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";

const DO: Record<NextStatus, string> = { active: "Make it active", trial: "Put it on trial", suspended: "Suspend it" };
const NEXT: Record<string, NextStatus[]> = { trial: ["active", "suspended"], active: ["trial", "suspended"], suspended: ["active", "trial"] };

/** Whether a school may use the system, and the ways to change that. The demo school stays one. */
export function SchoolStatus({ school }: { school: School }) {
  const changed = useSchoolsChanged();
  const [stopping, setStopping] = useState(false);
  const change = useMutation({
    mutationFn: (status: NextStatus) => answer(api.PATCH("/superadmin/schools/{id}/status", { params: { path: { id: school.id } }, body: { status } })),
    onSuccess: () => setStopping(false),
    onSettled: changed,
  });
  const { name, look } = statusOf(school);
  const next = NEXT[school.status] ?? [];

  return (
    <section aria-label="Status" className="space-y-3">
      <Badge variant={look}>{name}</Badge>
      {school.status === "suspended" && <p className="max-w-prose">Nobody at the school can open it. Everything in it is as they left it.</p>}
      {stopping
        ? (
            <FormCard title={`Suspend ${school.name}?`} action="Suspend it" doing="Suspending…" undo pending={change.isPending} error={change.error} onSubmit={() => change.mutate("suspended")} onCancel={() => setStopping(false)}>
              <p>Staff and parents are told that the school’s account is suspended, and can open nothing until you make it active again. Nothing is deleted.</p>
            </FormCard>
          )
        : (
            <>
              {next.length > 0 && (
                <div className="flex flex-wrap gap-3">
                  {next.map(status => (
                    <Button
                      key={status}
                      variant={status === "suspended" ? "undo" : "plain"}
                      disabled={change.isPending}
                      onClick={() => {
                        change.reset();
                        if (status === "suspended")
                          setStopping(true);
                        else
                          change.mutate(status);
                      }}
                    >
                      {DO[status]}
                    </Button>
                  ))}
                </div>
              )}
              <SaveProblem error={change.error} />
            </>
          )}
    </section>
  );
}
