"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

import { Balance } from "@/components/balance";
import { Field, FIELD } from "@/components/field";
import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { TextLink } from "@/components/text-link";
import { Button } from "@/components/ui/button";
import { RowName, Table, TableHead, Td, Th, Tr } from "@/components/ui/table";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { counted } from "@/lib/counted";
import { kes, shillings } from "@/lib/money";
import { classBalances, MONEY } from "@/lib/queries";

export default function ClassBalances() {
  const { streamId } = useParams<{ streamId: string }>();
  const [byName, setByName] = useState(false);
  const classes = useQuery(classBalances);
  const pupils = useQuery({
    queryKey: [...MONEY, "class", streamId],
    queryFn: () => answer(api.GET("/balances", { params: { query: { streamId, limit: 500 } } })),
  });

  const summary = classes.data?.classes.find(c => c.streamId === streamId);
  const name = summary ? `${summary.gradeLevelName} ${summary.streamName}` : "Class";

  if (!pupils.data) {
    return (
      <>
        <PageTitle>{name}</PageTitle>
        <Waiting query={pupils} />
      </>
    );
  }

  // The API lists by family name, and a sort keeps that order between equals.
  const rows = byName ? pupils.data.balances : pupils.data.balances.toSorted((a, b) => b.balanceCents - a.balanceCents);
  const owing = rows.filter(r => r.balanceCents > 0).length;

  return (
    <>
      <Stale query={pupils} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p><TextLink href="/">All classes</TextLink></p>
          <PageTitle>{name}</PageTitle>
          <p>
            {owing === 0
              ? `Nobody here owes anything, out of ${counted(rows.length, "pupil", "pupils")}.`
              : `${owing} of ${counted(rows.length, "pupil", "pupils")} ${owing === 1 ? "owes" : "owe"} ${kes(pupils.data.totalOutstandingCents)}.`}
          </p>
        </div>
        {owing > 0 && <Button variant="plain" asChild><Link href={`/reminders?class=${streamId}`}>Text a reminder to this class</Link></Button>}
      </div>

      {rows.length > 0 && (
        <>
          <div className="max-w-60">
            <Field label="Order">
              {props => (
                <select {...props} className={FIELD} value={byName ? "name" : "owed"} onChange={e => setByName(e.target.value === "name")}>
                  <option value="owed">Most owed first</option>
                  <option value="name">By family name</option>
                </select>
              )}
            </Field>
          </div>
          <Table caption={`What each pupil in ${name} owes`}>
            <TableHead>
              <Th>Pupil</Th>
              <Th from="sm">Admission number</Th>
              <Th figure from="md">Billed</Th>
              <Th figure from="md">Paid</Th>
              <Th figure>Balance</Th>
            </TableHead>
            <tbody>
              {rows.map(row => (
                <Tr key={row.studentId}>
                  <RowName>
                    <TextLink href={`/pupils/${row.studentId}`}>{row.name}</TextLink>
                    <span className="block text-base text-muted-foreground sm:hidden">{row.admissionNumber}</span>
                  </RowName>
                  <Td from="sm">{row.admissionNumber}</Td>
                  <Td figure from="md">{shillings(row.billedCents)}</Td>
                  <Td figure from="md">{shillings(row.paidCents)}</Td>
                  <Td figure className="whitespace-normal"><Balance cents={row.balanceCents} /></Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </>
      )}
    </>
  );
}
