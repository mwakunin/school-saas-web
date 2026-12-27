"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { TextLink } from "@/components/text-link";
import { Button } from "@/components/ui/button";
import { RowName, Table, TableHead, Td, Th, Tr } from "@/components/ui/table";
import { counted } from "@/lib/counted";
import { kes, shillings } from "@/lib/money";
import { classBalances, queueSize } from "@/lib/queries";

export default function Balances() {
  const balances = useQuery(classBalances);
  const queue = useQuery(queueSize);

  if (!balances.data) {
    return (
      <>
        <PageTitle>Balances</PageTitle>
        <Waiting query={balances} />
      </>
    );
  }

  const { classes, totalOutstandingCents, totalOwingCount, year } = balances.data;

  return (
    <>
      <Stale query={balances} />
      <div className="space-y-1">
        <PageTitle tab="Balances">
          {totalOwingCount === 0
            ? "Nobody owes the school anything"
            : `${counted(totalOwingCount, "pupil owes", "pupils owe")} ${kes(totalOutstandingCents)}`}
        </PageTitle>
        {year && (
          <p className="max-w-prose text-muted-foreground">
            {`Everything billed so far less everything paid, for the ${year} classes. A family that has paid ahead does not make another family's debt smaller.`}
          </p>
        )}
      </div>

      {Boolean(queue.data?.unmatchedCount) && (
        <div className="slip flex flex-wrap items-center justify-between gap-3 py-3 pl-6 pr-4">
          <p>
            <strong>{counted(queue.data!.unmatchedCount, "M-Pesa payment", "M-Pesa payments")}</strong>
            {`, ${kes(queue.data!.unmatchedCents)} in all, ${queue.data!.unmatchedCount === 1 ? "is" : "are"} not on any pupil's account yet.`}
          </p>
          <Button asChild><Link href="/mpesa">Match them</Link></Button>
        </div>
      )}

      {classes.length === 0
        ? (
            <p>
              {"There are no classes this year yet. Once there are, "}
              <TextLink href="/import">add your pupils</TextLink>
              .
            </p>
          )
        : (
            <Table caption="What each class owes, in shillings">
              <TableHead>
                <Th>Class</Th>
                <Th figure from="sm">Pupils</Th>
                <Th figure from="md">Billed</Th>
                <Th figure from="md">Paid</Th>
                <Th figure from="md">Paid ahead</Th>
                <Th figure>Owed (KES)</Th>
                <Th figure>Pupils who owe</Th>
              </TableHead>
              <tbody>
                {classes.map(row => (
                  <Tr key={row.streamId}>
                    <RowName>
                      <TextLink href={`/classes/${row.streamId}`} className="inline-flex min-h-6 items-center">
                        {`${row.gradeLevelName} ${row.streamName}`}
                      </TextLink>
                    </RowName>
                    <Td figure from="sm">{row.studentCount}</Td>
                    <Td figure from="md">{shillings(row.billedCents)}</Td>
                    <Td figure from="md">{shillings(row.paidCents)}</Td>
                    <Td figure from="md">{shillings(row.outstandingCents - row.netCents)}</Td>
                    <Td figure className={row.outstandingCents > 0 ? "font-semibold text-owed" : "text-muted-foreground"}>
                      {shillings(row.outstandingCents)}
                    </Td>
                    <Td figure>{row.owingCount}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
    </>
  );
}
