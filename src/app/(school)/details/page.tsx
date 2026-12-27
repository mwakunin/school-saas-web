"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { TextField, Tick } from "@/components/field";
import { FormCard } from "@/components/form-card";
import { PageTitle, Waiting } from "@/components/page-states";
import { Alert } from "@/components/ui/alert";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import type { paths } from "@/lib/api/schema";
import { ME } from "@/lib/me";
import { SCHOOL } from "@/lib/school";

type Details = paths["/school"]["get"]["responses"][200]["content"]["application/json"];

const DETAILS = [...SCHOOL, "details"];

export default function SchoolDetails() {
  const school = useQuery({ queryKey: DETAILS, queryFn: () => answer(api.GET("/school")) });

  return (
    <>
      <div className="space-y-1">
        <PageTitle>School details</PageTitle>
        <p className="max-w-prose text-muted-foreground">
          What is printed at the top of report cards, certificates and receipts. Ones already finalised keep what they
          were printed with.
        </p>
      </div>
      {school.data ? <Edit school={school.data} /> : <Waiting query={school} />}
    </>
  );
}

interface Typed {
  name: string;
  county: string;
  postalAddress: string;
  phone: string;
  email: string;
  showsPositions: boolean;
}

const asTyped = (school: Details): Typed => ({
  name: school.name,
  county: school.county ?? "",
  postalAddress: school.postalAddress ?? "",
  phone: school.phone ?? "",
  email: school.email ?? "",
  showsPositions: school.showsPositions,
});

/** What was typed that is not on record. The API takes the spaces at the ends off too. */
function changesTo(saved: Typed, typed: Partial<Typed>): Partial<Typed> {
  const trimmed = Object.entries(typed).map(([key, value]) => [key, typeof value === "string" ? value.trim() : value] as const);
  return Object.fromEntries(trimmed.filter(([key, value]) => value !== saved[key as keyof Typed]));
}

function Edit({ school }: { school: Details }) {
  const client = useQueryClient();
  /** Only what was changed here, so that saving a phone number leaves alone what somebody else has changed since. */
  const [typed, setTyped] = useState<Partial<Typed>>({});
  const { name, county, postalAddress, phone, email, showsPositions } = { ...asTyped(school), ...typed };
  const changes = changesTo(asTyped(school), typed);

  const save = useMutation({
    mutationFn: async (body: Partial<Typed>) => Object.keys(body).length > 0 ? answer(api.PATCH("/school", { body })) : school,
    onSuccess: (now) => {
      client.setQueryData(DETAILS, now);
      // Anything typed while it was being saved stays.
      setTyped(old => changesTo(asTyped(now), old));
    },
    // The school's name is at the top of every page.
    onSettled: () => Promise.all([client.invalidateQueries({ queryKey: SCHOOL }), client.invalidateQueries({ queryKey: ME })]),
  });
  const type = (now: Partial<Typed>) => setTyped(old => ({ ...old, ...now }));

  const nameProblem = name.trim().length < 2 ? "Type the school’s name." : null;
  const emailProblem = !email.trim() || /^\S+@\S+\.\S+$/.test(email.trim()) ? null : "Type an email address, or leave it empty.";

  return (
    <>
      <FormCard
        title="Printed on documents"
        action="Save"
        pending={save.isPending}
        ready={!nameProblem && !emailProblem}
        error={save.error}
        onSubmit={() => save.mutate(changes)}
      >
        {tried => (
          <>
            <TextField label="Name of the school" maxLength={200} value={name} onChange={e => type({ name: e.target.value })} problem={tried && nameProblem} />
            <TextField label="Postal address" hint="Such as P.O. Box 123, 00100 Nairobi" maxLength={200} value={postalAddress} onChange={e => type({ postalAddress: e.target.value })} />
            <TextField label="County" maxLength={100} value={county} onChange={e => type({ county: e.target.value })} />
            <TextField label="Phone" type="tel" maxLength={30} value={phone} onChange={e => type({ phone: e.target.value })} />
            <TextField label="Email" type="email" value={email} onChange={e => type({ email: e.target.value })} problem={tried && emailProblem} />
            <Tick
              label="Show each pupil’s position in class"
              hint="On report cards finalised from now on, and to parents. Without it, no position is worked out for anybody to see."
              checked={showsPositions}
              onChange={e => type({ showsPositions: e.target.checked })}
            />
          </>
        )}
      </FormCard>
      {save.isSuccess && Object.keys(changes).length === 0 && <Alert variant="done" role="status">Saved.</Alert>}
    </>
  );
}
