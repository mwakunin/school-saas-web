"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { today } from "@/lib/dates";
import { hostOf, type NewSchool, STATUS, subdomainFor, subdomainProblem, useSchoolAdded, useSchoolsChanged } from "@/lib/platform";

import { Choice, TextField } from "../field";
import { FormCard } from "../form-card";

type Start = NonNullable<NewSchool["status"]>;
const STARTS: Start[] = ["trial", "active", "demo"];

/** A new school opens with its nine grades and its first year's three terms, for the head to correct. */
export function AddSchool({ onAdded, onCancel }: { onAdded: (id: string) => void; onCancel: () => void }) {
  const changed = useSchoolsChanged();
  const added = useSchoolAdded();
  const [name, setName] = useState("");
  /** Follows the name until somebody types their own. */
  const [ownAddress, setAddress] = useState<string | null>(null);
  const [county, setCounty] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [year, setYear] = useState(today().slice(0, 4));
  const [status, setStatus] = useState<Start>("trial");
  const subdomain = ownAddress ?? subdomainFor(name);

  const add = useMutation({
    mutationFn: () => answer(api.POST("/superadmin/schools", {
      body: {
        name: name.trim(),
        subdomain,
        county: county.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        status,
        academicYear: Number(year),
      },
    })),
    onSuccess: async ({ school }) => {
      // Its page finds it in the list of schools.
      await added(school);
      onAdded(school.id);
    },
    onError: changed,
  });

  const problems = {
    name: name.trim().length < 2 && "Type the school’s name.",
    address: subdomainProblem(subdomain),
    email: email.trim() !== "" && !/^\S+@\S+\.\S+$/.test(email.trim()) && "Type a whole email address, or leave it out.",
    year: !/^20[2-9]\d$/.test(year.trim()) && "Type a year, such as 2027.",
  };

  return (
    <FormCard
      title="Add a school"
      action="Add the school"
      doing="Adding…"
      pending={add.isPending}
      ready={!Object.values(problems).some(Boolean)}
      error={add.error}
      unsure="Look at the list below first. If the school is in it, it was added."
      onSubmit={() => add.mutate()}
      onCancel={onCancel}
    >
      {tried => (
        <>
          <p>It starts with Grade 1 to Grade 9 and the year’s three terms. The head corrects the dates and adds the classes.</p>
          <TextField label="Name of the school" autoComplete="off" maxLength={200} value={name} onChange={e => setName(e.target.value)} problem={tried && problems.name} />
          <TextField
            label="Its address here"
            hint={<span className="break-all">{`They sign in at ${hostOf(subdomain || "…")}. It cannot be changed later.`}</span>}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={63}
            value={subdomain}
            onChange={e => setAddress(e.target.value.trim().toLowerCase())}
            problem={tried && problems.address}
          />
          <TextField label="County (optional)" autoComplete="off" maxLength={100} value={county} onChange={e => setCounty(e.target.value)} />
          <TextField label="Phone (optional)" type="tel" autoComplete="off" maxLength={30} value={phone} onChange={e => setPhone(e.target.value)} />
          <TextField label="Email (optional)" type="email" autoComplete="off" value={email} onChange={e => setEmail(e.target.value)} problem={tried && problems.email} />
          <TextField label="First school year" inputMode="numeric" autoComplete="off" className="max-w-32" value={year} onChange={e => setYear(e.target.value)} problem={tried && problems.year} />
          <Choice label="Starts as" className="max-w-60" value={status} onChange={e => setStatus(e.target.value as Start)}>
            {STARTS.map(one => <option key={one} value={one}>{STATUS[one].name}</option>)}
          </Choice>
        </>
      )}
    </FormCard>
  );
}
