import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState } from "react";

import { type Account, type Bill, CORRECTING, termName } from "@/lib/account";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { onDay, today } from "@/lib/dates";
import { shillings } from "@/lib/money";
import { MONEY } from "@/lib/queries";
import { cn } from "@/lib/utils";

import { ReasonForm } from "../reason-form";
import { TextLink } from "../text-link";
import { Button } from "../ui/button";
import { RowName, Table, TableHead, Td, Th } from "../ui/table";
import { ChangeBill } from "./change-bill";

/** One row per term, with the lines the total is made of under it, and the ways to put one right. */
export function Bills({ student, invoices }: { student: Account["student"]; invoices: Bill[] }) {
  const client = useQueryClient();
  const [open, setOpen] = useState<{ id: string; what: "change" | "cancel" } | null>(null);
  const close = () => setOpen(null);
  /** One at a time: the form that is being saved closes when it is, and must not take another with it. */
  const saving = useIsMutating({ mutationKey: CORRECTING }) > 0;

  const cancel = useMutation({
    mutationKey: CORRECTING,
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      answer(api.POST("/invoices/{id}/void", { params: { path: { id } }, body: { reason } })),
    onSuccess: close,
    // It may be done after all. If so its form goes, and the bill says so.
    onSettled: () => client.invalidateQueries({ queryKey: MONEY }),
  });

  return (
    <section className="space-y-2">
      <h2>Bills</h2>
      {invoices.length === 0
        ? (
            <p>
              {"No bill has been raised for this pupil yet. "}
              <TextLink href="/bills">Raise bills</TextLink>
            </p>
          )
        : (
            <Table caption="Bills by term, in shillings">
              <TableHead>
                <Th>Term</Th>
                <Th figure from="sm">Total</Th>
                <Th figure from="sm">Paid</Th>
                <Th figure>Left to pay (KES)</Th>
              </TableHead>
              <tbody>
                {invoices.map((bill) => {
                  const here = open?.id === bill.id && !bill.voidedAt ? open.what : null;
                  return (
                    <Fragment key={bill.id}>
                      <tr className={cn(bill.voidedAt && "text-muted-foreground")}>
                        <RowName className={cn(here && "border-b-0")}>
                          <details>
                            <summary className="min-h-6 font-semibold">{termName(bill)}</summary>
                            <ul className="mt-1 max-w-sm">
                              {bill.lines.map(line => (
                                <li key={line.id} className="flex justify-between gap-4">
                                  <span>{line.description}</span>
                                  <span>{shillings(line.amountCents)}</span>
                                </li>
                              ))}
                            </ul>
                            {!bill.voidedAt && (
                              <div className="flex flex-wrap gap-2 py-3">
                                <Button variant="plain" disabled={saving} onClick={() => setOpen({ id: bill.id, what: "change" })}>Change this bill</Button>
                                <Button
                                  variant="undo"
                                  disabled={saving}
                                  onClick={() => {
                                    cancel.reset();
                                    setOpen({ id: bill.id, what: "cancel" });
                                  }}
                                >
                                  Cancel this bill
                                </Button>
                              </div>
                            )}
                          </details>
                          <Due bill={bill} />
                        </RowName>
                        <Td figure from="sm" className={cn(here && "border-b-0")}>{shillings(bill.totalCents)}</Td>
                        <Td figure from="sm" className={cn(here && "border-b-0")}>{shillings(bill.paidCents)}</Td>
                        <Td figure className={cn(bill.outstandingCents > 0 ? "font-semibold text-owed" : "text-muted-foreground", here && "border-b-0")}>
                          {shillings(bill.outstandingCents)}
                        </Td>
                      </tr>
                      {here && (
                        <tr>
                          <Td colSpan={4} className="pb-4">
                            {here === "change"
                              ? <ChangeBill bill={bill} gradeName={student.gradeLevelName} onDone={close} />
                              : (
                                  <ReasonForm
                                    title={`Cancel the bill for ${termName(bill)}`}
                                    explain="It is no longer owed, and stays on the record with your reason. This pupil cannot be given another bill for the term, so if only an amount is wrong, change the bill instead. Money already put to it stays there until you take it off."
                                    label="Why, for the record"
                                    action="Cancel the bill"
                                    doing="Cancelling…"
                                    undo
                                    pending={cancel.isPending}
                                    error={cancel.error}
                                    onSubmit={reason => cancel.mutate({ id: bill.id, reason })}
                                    onCancel={close}
                                  />
                                )}
                          </Td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </Table>
          )}
    </section>
  );
}

function Due({ bill }: { bill: Bill }) {
  if (bill.voidedAt)
    return <span className="text-base">{`Cancelled on ${onDay(bill.voidedAt)}`}</span>;
  if (!bill.dueOn || bill.outstandingCents <= 0)
    return null;
  const late = bill.dueOn < today();
  return (
    <span className={cn("text-base", late ? "font-semibold text-owed" : "text-muted-foreground")}>
      {`${late ? "Was due" : "Due"} on ${onDay(bill.dueOn)}`}
    </span>
  );
}
