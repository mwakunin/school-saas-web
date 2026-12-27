import { useState } from "react";

import type { Pupil } from "@/lib/register";

import { Choice, TextField } from "../field";

/** What the register holds about a child, as it is typed. */
export interface Details {
  admissionNumber: string;
  givenName: string;
  middleNames: string;
  familyName: string;
  preferredName: string;
  dateOfBirth: string;
  sex: "" | "male" | "female";
  upiNumber: string;
  birthCertNumber: string;
  previousSchool: string;
}

export const EMPTY: Details = {
  admissionNumber: "",
  givenName: "",
  middleNames: "",
  familyName: "",
  preferredName: "",
  dateOfBirth: "",
  sex: "",
  upiNumber: "",
  birthCertNumber: "",
  previousSchool: "",
};

const REQUIRED = ["admissionNumber", "givenName", "familyName"] as const;

export function detailsOf(pupil: Pupil): Details {
  return {
    admissionNumber: pupil.admissionNumber,
    givenName: pupil.givenName,
    middleNames: pupil.middleNames ?? "",
    familyName: pupil.familyName,
    preferredName: pupil.preferredName ?? "",
    dateOfBirth: pupil.dateOfBirth ?? "",
    sex: pupil.sex === "male" || pupil.sex === "female" ? pupil.sex : "",
    upiNumber: pupil.upiNumber ?? "",
    birthCertNumber: pupil.birthCertNumber ?? "",
    previousSchool: pupil.previousSchool ?? "",
  };
}

/** The typed details, trimmed, with what was left empty as `empty`: null takes a detail away, undefined leaves it out. */
export function detailsToSend<Empty extends null | undefined>(typed: Details, empty: Empty) {
  const or = (value: string): string | Empty => value.trim() || empty;
  return {
    admissionNumber: typed.admissionNumber.trim(),
    givenName: typed.givenName.trim(),
    familyName: typed.familyName.trim(),
    middleNames: or(typed.middleNames),
    preferredName: or(typed.preferredName),
    dateOfBirth: or(typed.dateOfBirth),
    sex: (typed.sex || empty) as "male" | "female" | Empty,
    upiNumber: or(typed.upiNumber),
    birthCertNumber: or(typed.birthCertNumber),
    previousSchool: or(typed.previousSchool),
  };
}

export function useDetails(start: Details) {
  const [typed, setTyped] = useState(start);
  return {
    typed,
    set: (change: Partial<Details>) => setTyped(before => ({ ...before, ...change })),
    ready: REQUIRED.every(key => typed[key].trim()),
  };
}

export function DetailsFields({ typed, set, tried }: ReturnType<typeof useDetails> & { tried: boolean }) {
  const text = (key: Exclude<keyof Details, "sex">) => ({
    value: typed[key],
    onChange: (event: { target: { value: string } }) => set({ [key]: event.target.value }),
    autoComplete: "off",
  });
  const missing = (key: typeof REQUIRED[number], say: string) => tried && !typed[key].trim() && say;

  return (
    <>
      <TextField
        label="Admission number"
        hint="Parents type it when they pay by M-Pesa, so it has to be the one they were given"
        maxLength={50}
        {...text("admissionNumber")}
        problem={missing("admissionNumber", "Give the pupil an admission number.")}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="First name" maxLength={100} {...text("givenName")} problem={missing("givenName", "Type the first name.")} />
        <TextField label="Middle names" maxLength={200} {...text("middleNames")} />
        <TextField label="Family name" maxLength={100} {...text("familyName")} problem={missing("familyName", "Type the family name.")} />
        <TextField label="Called" hint="If not by the first name" maxLength={100} {...text("preferredName")} />
        <TextField label="Date of birth" type="date" {...text("dateOfBirth")} />
        <Choice label="Girl or boy" value={typed.sex} onChange={e => set({ sex: e.target.value as Details["sex"] })}>
          <option value="">Not recorded</option>
          <option value="female">Girl</option>
          <option value="male">Boy</option>
        </Choice>
        <TextField label="UPI number" hint="From NEMIS" maxLength={50} {...text("upiNumber")} />
        <TextField label="Birth certificate number" maxLength={50} {...text("birthCertNumber")} />
      </div>
      <TextField label="School they came from" maxLength={200} {...text("previousSchool")} />
    </>
  );
}
