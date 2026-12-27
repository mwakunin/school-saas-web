"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";

import { Balance } from "@/components/balance";
import { Stale, Waiting } from "@/components/page-states";
import { PlainLink } from "@/components/text-link";
import { RowName, Table, TableHead, Td, Th } from "@/components/ui/table";
import { howPaid, termName } from "@/lib/account";
import { onDay } from "@/lib/dates";
import { kes, shillings } from "@/lib/money";
import { type ChildFees, feesOf, receiptFile } from "@/lib/portal";
import { schoolDetails } from "@/lib/school";
import { cn } from "@/lib/utils";

export default function Fees() {
  const { id } = useParams<{ id: string }>();
  const fees = useQuery(feesOf(id));
  if (!fees.data)
    return <Waiting query={fees} />;

  const { balanceCents, payToAccount, invoices, payments } = fees.data;
  return (
    <>
      <Stale query={fees} />
      <section className="space-y-1">
        <h2>Balance</h2>
        <p className="text-2xl"><Balance cents={balanceCents} /></p>
      </section>
      <HowToPay account={payToAccount} />
      <Bills invoices={invoices} />
      <Payments childId={id} payments={payments} />
    </>
  );
}

function HowToPay({ account }: { account: string }) {
  const school = useQuery(schoolDetails);
  const paybill = school.data?.mpesaShortcode;
  return (
    <section className="space-y-2">
      <h2>How to pay</h2>
      {!school.data && <Waiting query={school} />}
      <Stale query={school} />
      {school.data && !paybill && <p>Ask the school office how to pay.</p>}
      {paybill && (
        <>
          <p>In M-Pesa, choose Lipa na M-Pesa, then Pay Bill, and type:</p>
          <dl className="grid w-fit grid-cols-[auto_auto] items-baseline gap-x-6 gap-y-1 border-2 border-primary px-5 py-3">
            <dt>Business number</dt>
            <dd className="text-xl font-bold">{paybill}</dd>
            <dt>Account number</dt>
            <dd className="text-xl font-bold">{account}</dd>
          </dl>
          <p className="max-w-xl text-base text-muted-foreground">The account number tells the school which child the money is for, so type it as it is here.</p>
        </>
      )}
    </section>
  );
}

function Bills({ invoices }: { invoices: ChildFees["invoices"] }) {
  const newest = invoices.find(bill => !bill.voidedAt)?.id;
  return (
    <section className="space-y-2">
      <h2>Bills</h2>
      {invoices.length === 0
        ? <p>The school has not sent a bill yet.</p>
        : (
            <Table caption="Bills by term, in shillings" className="max-w-2xl">
              <TableHead>
                <Th>Term</Th>
                <Th figure>Amount (KES)</Th>
              </TableHead>
              <tbody>
                {invoices.map(bill => (
                  <tr key={bill.id} className={cn(bill.voidedAt && "text-muted-foreground")}>
                    <RowName>
                      <details open={bill.id === newest}>
                        <summary className="min-h-6 font-semibold">{termName(bill)}</summary>
                        <ul className="mt-1 max-w-sm">
                          {bill.lines.map((line, at) => (
                            <li key={at} className="flex justify-between gap-4">
                              <span>{line.description}</span>
                              <span>{shillings(line.amountCents)}</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                      <span className="text-base text-muted-foreground">
                        {bill.voidedAt ? `Cancelled on ${onDay(bill.voidedAt)}, so there is nothing to pay for it` : bill.dueOn && `Pay by ${onDay(bill.dueOn)}`}
                      </span>
                    </RowName>
                    <Td figure className={cn("font-semibold", bill.voidedAt && "font-normal line-through")}>{shillings(bill.totalCents)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
    </section>
  );
}

function Payments({ childId, payments }: { childId: string; payments: ChildFees["payments"] }) {
  return (
    <section className="space-y-2">
      <h2>Payments</h2>
      {payments.length === 0
        ? <p>The school has not received a payment yet.</p>
        : (
            <ul className="max-w-2xl">
              {payments.map(payment => (
                <li key={payment.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-border py-2.5 first:border-t">
                  <div>
                    <p>
                      <strong className={cn("font-semibold", payment.reversedAt && "text-muted-foreground line-through")}>{kes(payment.amountCents)}</strong>
                      {howPaid(payment)}
                      {payment.reference && <span className="text-muted-foreground">{`, ref ${payment.reference}`}</span>}
                    </p>
                    {payment.reversedAt && <p className="font-semibold text-owed">{`Taken off on ${onDay(payment.reversedAt)}. Ask the office if you do not know why.`}</p>}
                  </div>
                  {!payment.reversedAt && (
                    <PlainLink href={receiptFile(childId, payment.id)} target="_blank">
                      Receipt
                      <span className="sr-only">{` for ${kes(payment.amountCents)} on ${onDay(payment.receivedAt)}`}</span>
                    </PlainLink>
                  )}
                </li>
              ))}
            </ul>
          )}
    </section>
  );
}
