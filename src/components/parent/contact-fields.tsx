import { useState } from "react";

import { kenyanMobile, phone } from "@/lib/phone";
import type { Parent, PupilParent } from "@/lib/register";

import { TextField } from "../field";

export interface Contact {
  name: string;
  phone: string;
  altPhone: string;
  email: string;
  nationalId: string;
  occupation: string;
}

export const NOBODY_YET: Contact = { name: "", phone: "", altPhone: "", email: "", nationalId: "", occupation: "" };

export const contactOf = (parent: Parent | PupilParent): Contact => ({
  name: parent.name,
  phone: phone(parent.phone),
  altPhone: parent.altPhone ? phone(parent.altPhone) : "",
  email: parent.email ?? "",
  nationalId: parent.nationalId ?? "",
  occupation: parent.occupation ?? "",
});

export const NOT_A_MOBILE = "Type a Kenyan mobile number, such as 0712 345 678.";

/** Somebody's name and how to reach them, and what is still wrong with it. */
export function useContact(start: Contact) {
  const [typed, setTyped] = useState(start);
  const problems = {
    name: typed.name.trim() ? null : "Type their name.",
    phone: kenyanMobile(typed.phone) ? null : NOT_A_MOBILE,
    altPhone: !typed.altPhone.trim() || kenyanMobile(typed.altPhone) ? null : NOT_A_MOBILE,
    email: !typed.email.trim() || /^\S+@\S+\.\S+$/.test(typed.email.trim()) ? null : "Type the whole address, such as mary@example.com.",
  };
  return {
    typed,
    set: (change: Partial<Contact>) => setTyped(before => ({ ...before, ...change })),
    problems,
    ready: Object.values(problems).every(problem => !problem),
  };
}

/** What was typed, with what was left empty as `empty`: null takes it off the record, undefined leaves it out. */
export function contactToSend<Empty extends null | undefined>({ name, phone, ...rest }: Contact, empty: Empty) {
  const or = (value: string): string | Empty => value.trim() || empty;
  return { name: name.trim(), phone, altPhone: or(rest.altPhone), email: or(rest.email), nationalId: or(rest.nationalId), occupation: or(rest.occupation) };
}

export function ContactFields({ contact: { typed, set, problems }, tried, phoneHint, phoneKnown }: {
  contact: ReturnType<typeof useContact>;
  tried: boolean;
  phoneHint?: string;
  /** The number was given already, a step earlier. */
  phoneKnown?: boolean;
}) {
  const text = (key: keyof Contact) => ({
    value: typed[key],
    onChange: (event: { target: { value: string } }) => set({ [key]: event.target.value }),
    autoComplete: "off",
    problem: tried && key in problems && problems[key as keyof typeof problems],
  });
  return (
    <>
      <TextField label="Name" maxLength={200} {...text("name")} />
      {!phoneKnown && <TextField label="Mobile number" type="tel" inputMode="tel" hint={phoneHint} {...text("phone")} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Another number" type="tel" inputMode="tel" {...text("altPhone")} />
        <TextField label="Email" type="email" inputMode="email" maxLength={254} {...text("email")} />
        <TextField label="National ID number" maxLength={50} {...text("nationalId")} />
        <TextField label="Work" maxLength={100} {...text("occupation")} />
      </div>
    </>
  );
}
