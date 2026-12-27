"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { TextField, Tick } from "@/components/field";
import { FormCard } from "@/components/form-card";
import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { LinkButton, TextLink } from "@/components/text-link";
import { Button } from "@/components/ui/button";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { type Fee, FEES, feeSheet, feesFor } from "@/lib/fees";
import { centsTyped, kes, shillings } from "@/lib/money";
import { schoolShape, STAY, type Stay } from "@/lib/school";

type Typed = Pick<Fee, "name" | "amountCents" | "isOptional">;

export default function GradeFees() {
  const client = useQueryClient();
  const asked = useSearchParams();
  const termId = asked.get("term") ?? "";
  const stay: Stay = asked.get("stay") === "boarder" ? "boarder" : "day";
  const shape = useQuery(schoolShape);
  const fees = useQuery({ ...feesFor(termId), enabled: Boolean(termId) });
  /** The fee being corrected, or "new". */
  const [open, setOpen] = useState<string | null>(null);

  const term = shape.data?.terms.find(one => one.id === termId);
  const grade = shape.data?.grades.find(one => one.id === asked.get("grade"));
  const sheet = fees.data && grade && feeSheet(fees.data, grade.id, stay);

  const save = useMutation({
    mutationFn: async ({ id, fee }: { id: string | null; fee: Typed }) => {
      if (id)
        return answer(api.PATCH("/fee-items/{id}", { params: { path: { id } }, body: fee }));
      return sheet
        ? answer(api.POST("/fee-structures/{id}/items", { params: { path: { id: sheet.id } }, body: fee }))
        : answer(api.POST("/fee-structures", { body: { termId, gradeLevelId: grade!.id, boardingStatus: stay, items: [fee] } }));
    },
    onSuccess: () => setOpen(null),
    onSettled: () => client.invalidateQueries({ queryKey: FEES }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => answer(api.DELETE("/fee-items/{id}", { params: { path: { id } } })),
    onSuccess: () => setOpen(null),
    onSettled: () => client.invalidateQueries({ queryKey: FEES }),
  });

  if (shape.data && !(term && grade)) {
    return (
      <>
        <PageTitle>Fees</PageTitle>
        <p>
          {"This grade or term could not be found. "}
          <TextLink href="/fees">See all the fees</TextLink>
        </p>
      </>
    );
  }
  if (!shape.data || !fees.data || !term || !grade) {
    return (
      <>
        <PageTitle>Fees</PageTitle>
        <Waiting query={shape.data ? fees : shape} />
      </>
    );
  }

  const items = sheet?.items ?? [];
  /** One at a time: a form closes when it is saved, and must not take another with it. */
  const saving = save.isPending || remove.isPending;
  const show = (id: string | null) => {
    save.reset();
    remove.reset();
    setOpen(id);
  };

  return (
    <>
      <Stale query={fees} />
      <div className="space-y-1">
        <p><TextLink href={`/fees?term=${term.id}`}>{`All fees for ${term.name}`}</TextLink></p>
        <PageTitle>{`${grade.name}, ${STAY[stay].toLowerCase()}`}</PageTitle>
        <p>
          {items.length === 0
            ? `Nothing is charged for ${term.name} yet, so these pupils cannot be billed.`
            : `${kes(sheet!.mandatoryTotalCents)} for ${term.name}, on every bill.`}
        </p>
      </div>

      {items.length > 0 && (
        <ul className="max-w-2xl divide-y divide-border border-y border-border">
          {items.map(item => (
            <li key={item.id} className="py-3">
              {open === item.id
                ? (
                    <FeeForm
                      title={`Correct ${item.name}`}
                      fee={item}
                      action="Save"
                      pending={saving}
                      error={save.error ?? remove.error}
                      onSubmit={fee => save.mutate({ id: item.id, fee })}
                      onRemove={() => remove.mutate(item.id)}
                      onCancel={() => show(null)}
                    />
                  )
                : (
                    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                      <span>
                        {item.name}
                        {item.isOptional && <span className="block text-base text-muted-foreground">Optional: only on the bills you add it to</span>}
                      </span>
                      <span className="flex items-baseline gap-4">
                        <span className="font-semibold">{kes(item.amountCents)}</span>
                        <LinkButton disabled={saving} onClick={() => show(item.id)}>
                          Change
                          <span className="sr-only">{` ${item.name}`}</span>
                        </LinkButton>
                      </span>
                    </div>
                  )}
            </li>
          ))}
        </ul>
      )}

      {open === "new"
        ? (
            <FeeForm
              title="Add a fee"
              action="Add it"
              pending={saving}
              error={save.error}
              unsure="Look at the list above first. If the fee is there, it was added."
              onSubmit={fee => save.mutate({ id: null, fee })}
              onCancel={() => show(null)}
            />
          )
        : <Button disabled={saving} onClick={() => show("new")}>Add a fee</Button>}
    </>
  );
}

function FeeForm({ title, fee, action, pending, error, unsure, onSubmit, onRemove, onCancel }: {
  title: string;
  fee?: Fee;
  action: string;
  pending: boolean;
  error: unknown;
  unsure?: string;
  onSubmit: (fee: Typed) => void;
  onRemove?: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(fee?.name ?? "");
  const [amount, setAmount] = useState(fee ? shillings(fee.amountCents) : "");
  const [isOptional, setOptional] = useState(fee?.isOptional ?? false);

  const cents = centsTyped(amount);
  const nameProblem = name.trim() ? null : "Name it as it should read on the bill, such as Tuition.";
  const amountProblem = cents === null ? "Type whole shillings, such as 12,000." : null;

  return (
    <FormCard
      title={title}
      action={action}
      pending={pending}
      ready={!nameProblem && !amountProblem}
      error={error}
      unsure={unsure}
      onSubmit={() => onSubmit({ name: name.trim(), amountCents: cents!, isOptional })}
      onCancel={onCancel}
      more={onRemove && <Button variant="undo" onClick={onRemove} disabled={pending}>Remove this fee</Button>}
    >
      {tried => (
        <>
          <TextField label="Name" autoComplete="off" maxLength={100} value={name} onChange={e => setName(e.target.value)} problem={tried && nameProblem} />
          <TextField label="Amount in shillings" inputMode="numeric" autoComplete="off" value={amount} onChange={e => setAmount(e.target.value)} problem={tried && amountProblem} />
          <Tick
            label="Optional"
            hint="Such as transport or lunch. It goes on nobody's bill until you add it to a pupil's."
            checked={isOptional}
            onChange={e => setOptional(e.target.checked)}
          />
        </>
      )}
    </FormCard>
  );
}
