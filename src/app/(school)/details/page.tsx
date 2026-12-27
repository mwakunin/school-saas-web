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

function Edit({ school }: { school: Details }) {
  const client = useQueryClient();
  const [name, setName] = useState(school.name);
  const [county, setCounty] = useState(school.county ?? "");
  const [postalAddress, setAddress] = useState(school.postalAddress ?? "");
  const [phone, setPhone] = useState(school.phone ?? "");
  const [email, setEmail] = useState(school.email ?? "");
  const [showsPositions, setPositions] = useState(school.showsPositions);

  const save = useMutation({
    mutationFn: () => answer(api.PATCH("/school", { body: { name, county, postalAddress, phone, email: email.trim(), showsPositions } })),
    onSuccess: saved => client.setQueryData(DETAILS, saved),
    // The school's name is at the top of every page.
    onSettled: () => Promise.all([client.invalidateQueries({ queryKey: SCHOOL }), client.invalidateQueries({ queryKey: ME })]),
  });

  const nameProblem = name.trim().length < 2 ? "Type the school’s name." : null;
  const emailProblem = !email.trim() || /^\S+@\S+\.\S+$/.test(email.trim()) ? null : "Type an email address, or leave it empty.";

  return (
    <>
      <FormCard title="Printed on documents" action="Save" pending={save.isPending} ready={!nameProblem && !emailProblem} error={save.error} onSubmit={() => save.mutate()}>
        {tried => (
          <>
            <TextField label="Name of the school" maxLength={200} value={name} onChange={e => setName(e.target.value)} problem={tried && nameProblem} />
            <TextField label="Postal address" hint="Such as P.O. Box 123, 00100 Nairobi" maxLength={200} value={postalAddress} onChange={e => setAddress(e.target.value)} />
            <TextField label="County" maxLength={100} value={county} onChange={e => setCounty(e.target.value)} />
            <TextField label="Phone" type="tel" maxLength={30} value={phone} onChange={e => setPhone(e.target.value)} />
            <TextField label="Email" type="email" value={email} onChange={e => setEmail(e.target.value)} problem={tried && emailProblem} />
            <Tick
              label="Show each pupil’s position in class"
              hint="On report cards finalised from now on, and to parents. Without it, no position is worked out for anybody to see."
              checked={showsPositions}
              onChange={e => setPositions(e.target.checked)}
            />
          </>
        )}
      </FormCard>
      {save.isSuccess && <Alert variant="done" role="status">Saved.</Alert>}
    </>
  );
}
