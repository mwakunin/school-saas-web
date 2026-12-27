import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { onDay } from "@/lib/dates";
import { fullName, type Pupil, useRegisterChanged } from "@/lib/register";

import { Facts } from "../facts";
import { FormCard } from "../form-card";
import { LinkButton } from "../text-link";
import { DetailsFields, detailsOf, detailsToSend, useDetails } from "./details";

/** What the register holds about the child. */
export function About({ pupil, office }: { pupil: Pupil; office: boolean }) {
  const [changing, setChanging] = useState(false);

  if (changing)
    return <ChangeDetails pupil={pupil} onDone={() => setChanging(false)} />;

  const missing = [
    [pupil.dateOfBirth, "date of birth"],
    [pupil.sex, "girl or boy"],
    [pupil.upiNumber, "UPI number"],
    [pupil.birthCertNumber, "birth certificate number"],
  ].filter(([value]) => !value).map(([, name]) => name);

  return (
    <section aria-labelledby="about" className="space-y-3">
      <h2 id="about">Details</h2>
      <Facts
        of={{
          "Full name": fullName(pupil),
          "Called": pupil.preferredName,
          "Admission number": pupil.admissionNumber,
          "Date of birth": pupil.dateOfBirth && onDay(pupil.dateOfBirth),
          "Girl or boy": pupil.sex && (pupil.sex === "female" ? "Girl" : "Boy"),
          "UPI number": pupil.upiNumber,
          "Birth certificate number": pupil.birthCertNumber,
          "Came from": pupil.previousSchool,
          "First day here": onDay(pupil.admittedOn),
        }}
      />
      {missing.length > 0 && <p className="max-w-prose text-muted-foreground">{`Not recorded yet: ${missing.join(", ")}.`}</p>}
      {office && <LinkButton onClick={() => setChanging(true)}>Change the details</LinkButton>}
    </section>
  );
}

function ChangeDetails({ pupil, onDone }: { pupil: Pupil; onDone: () => void }) {
  const changed = useRegisterChanged();
  const details = useDetails(detailsOf(pupil));
  const save = useMutation({
    mutationFn: () => answer(api.PATCH("/students/{id}", {
      params: { path: { id: pupil.id } },
      body: detailsToSend(details.typed, null),
    })),
    onSuccess: onDone,
    onSettled: changed,
  });

  return (
    <FormCard
      title="Change the details"
      action="Save"
      pending={save.isPending}
      ready={details.ready}
      error={save.error}
      onSubmit={() => save.mutate()}
      onCancel={onDone}
    >
      {tried => <DetailsFields {...details} tried={tried} />}
    </FormCard>
  );
}
