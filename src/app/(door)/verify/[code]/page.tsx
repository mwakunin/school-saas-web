"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import type { ReactNode } from "react";

import { DoorPage } from "@/components/door-page";
import { Facts } from "@/components/facts";
import { Stale, Waiting } from "@/components/page-states";
import { Card, SubjectTable } from "@/components/report-card/card";
import { Alert } from "@/components/ui/alert";
import { METHOD, termName } from "@/lib/account";
import { answer, Refusal } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import type { paths } from "@/lib/api/schema";
import { onDay } from "@/lib/dates";
import { kes } from "@/lib/money";
import type { CardSnapshot } from "@/lib/report-cards";

type Checked = paths["/verify/{code}"]["get"]["responses"][200]["content"]["application/json"];

const KIND: Record<Checked["documentType"], string> = {
  report_card: "report card",
  payment_receipt: "receipt",
  transition_certificate: "transition certificate",
};

/** What the square code on a printed document opens. Whoever holds the paper may look, without an account. */
export default function CheckDocument() {
  const { code } = useParams<{ code: string }>();
  // What it says never changes, but whether it still counts can, so it is asked again when somebody comes back to the page.
  const check = useQuery({
    queryKey: ["check", code],
    queryFn: () => answer(api.GET("/verify/{code}", { params: { path: { code } } })),
  });
  const unknown = check.error instanceof Refusal && [404, 422].includes(check.error.status);
  return (
    <DoorPage title="Is this document genuine?" wide>
      {check.data && !unknown && (
        <>
          <Stale query={check} />
          <Genuine document={check.data} />
        </>
      )}
      {unknown && (
        <Alert variant="problem" role="alert">
          <p className="font-semibold">No school here has issued a document with this code.</p>
          <p>If you typed the address, compare it with the one on the paper. If you scanned the paper, do not rely on it, and ask the school.</p>
        </Alert>
      )}
      {!check.data && !unknown && <Waiting query={check} />}
    </DoorPage>
  );
}

function Genuine({ document }: { document: Checked }) {
  const { documentType, school, student, status, statusReason, term, className, issuedAt } = document;
  const kind = KIND[documentType];
  const place = [school.name, school.county && `${school.county} County`].filter(Boolean).join(", ");
  return (
    <>
      {status === "valid"
        ? (
            <Alert variant="done" role="status">
              <p className="font-semibold">{`Yes. ${school.name} issued this ${kind}.`}</p>
              <p>Compare what is below with the paper. If anything is different, the paper has been changed.</p>
            </Alert>
          )
        : (
            <Alert variant="problem" role="alert">
              <p className="font-semibold">{`${school.name} issued this ${kind}, but it no longer counts.`}</p>
              {statusReason && <p>{`The school’s reason: ${statusReason}`}</p>}
            </Alert>
          )}
      <Facts
        of={{
          "School": school.renamedTo ? `${place} (now called ${school.renamedTo})` : place,
          "Pupil": student.name,
          "Admission number": student.admissionNumber,
          "Class": className,
          "Term": term && termName({ year: term.year, termNumber: term.number }),
          [documentType === "payment_receipt" ? "Paid on" : "Issued on"]: issuedAt && onDay(issuedAt),
          ...said(document),
        }}
      />
      <Body document={document} />
    </>
  );
}

/** What only one kind of document says about its pupil. The API gives it as it was printed, whatever that was. */
function said({ documentType, summary }: Checked): Record<string, ReactNode> {
  switch (documentType) {
    case "payment_receipt": {
      const { amountCents, method, reference } = summary as { amountCents: number; method: keyof typeof METHOD; reference: string | null };
      return { "Amount": kes(amountCents), "Paid by": METHOD[method], "Reference": reference };
    }
    case "transition_certificate": {
      const { student, milestone } = summary as { student: { upiNumber: string | null; dateOfBirth: string | null }; milestone: string };
      return {
        "Goes on to": milestone === "grade_6" ? "Junior school" : "Senior school",
        "Date of birth": student.dateOfBirth && onDay(student.dateOfBirth),
        "UPI number": student.upiNumber,
      };
    }
    case "report_card":
      return {};
  }
}

function Body({ document: { documentType, summary } }: { document: Checked }) {
  if (documentType === "report_card") {
    const card = summary as Pick<CardSnapshot, "learningAreas"> & {
      showsPositions: boolean | null;
      classTeacherComment: string | null;
      headComment: string | null;
      attendancePresent: number | null;
      attendanceTotal: number | null;
    };
    return <Card title="What the report card says" {...card} snapshot={{ learningAreas: card.learningAreas, showsPositions: card.showsPositions !== false }} />;
  }
  if (documentType === "transition_certificate") {
    const { learningAreas, headComment } = summary as Pick<CardSnapshot, "learningAreas"> & { headComment: string | null };
    return (
      <>
        <SubjectTable caption="What the certificate says" areas={learningAreas} />
        {headComment && <p className="whitespace-pre-line">{`The head wrote: ${headComment}`}</p>}
      </>
    );
  }
  return null;
}
