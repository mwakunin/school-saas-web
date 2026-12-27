"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { ClassChoice, classesToJoin } from "@/components/class-choice";
import { TextField } from "@/components/field";
import { FormCard } from "@/components/form-card";
import { PageTitle, Waiting } from "@/components/page-states";
import { DetailsFields, detailsToSend, EMPTY, useDetails } from "@/components/pupil/details";
import { StayChoice } from "@/components/pupil/stay-choice";
import { TextLink } from "@/components/text-link";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { today } from "@/lib/dates";
import { useRegisterChanged } from "@/lib/register";
import { schoolShape, type SchoolShape, type Stay } from "@/lib/school";

export default function Admit() {
  const shape = useQuery(schoolShape);
  return (
    <>
      <div className="space-y-1">
        <p><TextLink href="/pupils">The register</TextLink></p>
        <PageTitle>Admit a pupil</PageTitle>
        <p className="max-w-prose text-muted-foreground">
          {"For one pupil. A whole class is quicker "}
          <TextLink href="/import">from a sheet</TextLink>
          .
        </p>
      </div>
      {shape.data ? <Admission shape={shape.data} /> : <Waiting query={shape} />}
    </>
  );
}

function Admission({ shape }: { shape: SchoolShape }) {
  const router = useRouter();
  const changed = useRegisterChanged();
  const details = useDetails(EMPTY);
  const [admittedOn, setAdmitted] = useState(today);
  const [streamId, setStream] = useState("");
  const [boardingStatus, setStay] = useState<Stay>("day");

  const admit = useMutation({
    mutationFn: () => answer(api.POST("/students", {
      body: {
        ...detailsToSend(details.typed, undefined),
        admittedOn,
        enrollment: streamId ? { streamId, boardingStatus } : undefined,
      },
    })),
    onSuccess: pupil => router.push(`/pupils/${pupil.id}/record`),
    onSettled: changed,
  });

  const dateProblem = admittedOn ? null : "Choose the day.";
  const classProblem = streamId ? null : "Choose the class they join.";

  return (
    <FormCard
      title="The pupil"
      action="Admit the pupil"
      doing="Admitting…"
      pending={admit.isPending || admit.isSuccess}
      ready={details.ready && !dateProblem && !classProblem}
      error={admit.error}
      onSubmit={() => admit.mutate()}
    >
      {tried => (
        <>
          <DetailsFields {...details} tried={tried} />
          <div className="grid gap-4 sm:grid-cols-2">
            <ClassChoice classes={classesToJoin(shape)} none="Choose" value={streamId} onChange={e => setStream(e.target.value)} problem={tried && classProblem} />
            <TextField label="First day here" type="date" value={admittedOn} onChange={e => setAdmitted(e.target.value)} problem={tried && dateProblem} />
          </div>
          <StayChoice value={boardingStatus} onChange={setStay} />
          <p className="text-muted-foreground">Parents and guardians are added next, on the pupil’s record.</p>
        </>
      )}
    </FormCard>
  );
}
