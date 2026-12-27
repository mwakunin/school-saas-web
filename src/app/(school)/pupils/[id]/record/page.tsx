"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";

import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { About } from "@/components/pupil/about";
import { Parents } from "@/components/pupil/parents";
import { Placement } from "@/components/pupil/placement";
import { useIsOffice } from "@/lib/me";
import { classOf } from "@/lib/pupil";
import { fullName, pupilOf } from "@/lib/register";

export default function PupilRecord() {
  const { id } = useParams<{ id: string }>();
  const office = useIsOffice();
  const pupil = useQuery(pupilOf(id));

  if (!pupil.data) {
    return (
      <>
        <PageTitle>Pupil</PageTitle>
        <Waiting query={pupil} />
      </>
    );
  }

  return (
    <>
      <Stale query={pupil} />
      <div className="space-y-1">
        <PageTitle>{fullName(pupil.data)}</PageTitle>
        <p>{`${classOf(pupil.data)}, admission number ${pupil.data.admissionNumber}`}</p>
      </div>
      <Parents pupil={pupil.data} office={office} />
      <Placement pupil={pupil.data} office={office} />
      <About pupil={pupil.data} office={office} />
    </>
  );
}
