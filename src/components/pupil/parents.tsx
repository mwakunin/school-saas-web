import { useIsMutating, useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { phone } from "@/lib/phone";
import { CHANGING_PARENTS, type Pupil, type PupilParent, useRegisterChanged } from "@/lib/register";

import { FormCard } from "../form-card";
import { LinkButton, PlainLink, TextLink } from "../text-link";
import { Button } from "../ui/button";
import { AddParent } from "./add-parent";
import { type Link, LinkFields, linkToSend } from "./relationship";

/** The adults on a child's record: who to call, who pays, and who may collect the child. */
export function Parents({ pupil, office }: { pupil: Pupil; office: boolean }) {
  /** "add", or what is being done to one of them. */
  const [open, setOpen] = useState<"add" | { change?: string; remove?: string } | null>(null);
  const close = () => setOpen(null);
  const doing = typeof open === "object" ? open : null;
  /** One at a time: the form that is being saved closes when it is, and must not take another with it. */
  const saving = useIsMutating({ mutationKey: CHANGING_PARENTS }) > 0;

  return (
    <section aria-labelledby="parents" className="space-y-3">
      <h2 id="parents">Parents and guardians</h2>
      {pupil.guardians.length === 0
        ? <p>Nobody yet, so nobody can be called or texted about this child.</p>
        : (
            <ul className="max-w-3xl divide-y divide-border border-y border-border">
              {pupil.guardians.map(parent => (
                <li key={parent.id} className="py-3">
                  {doing?.change === parent.id
                    ? <ChangeLink pupil={pupil} parent={parent} onDone={close} />
                    : doing?.remove === parent.id
                      ? <Remove pupil={pupil} parent={parent} onDone={close} />
                      : (
                          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                            <div className="min-w-0">
                              <p>
                                {office
                                  ? <TextLink href={`/parents/${parent.id}`}>{parent.name}</TextLink>
                                  : <span className="font-semibold">{parent.name}</span>}
                                {parent.relationship && `, ${parent.relationship.toLowerCase()}`}
                              </p>
                              <p>
                                <PlainLink href={`tel:${parent.phone}`}>{phone(parent.phone)}</PlainLink>
                                {parent.altPhone && (
                                  <>
                                    {" or "}
                                    <PlainLink href={`tel:${parent.altPhone}`}>{phone(parent.altPhone)}</PlainLink>
                                  </>
                                )}
                              </p>
                              <p className="text-muted-foreground">{whatTheyDo(parent)}</p>
                              {!parent.canCollect && <p className="font-semibold text-owed">May not collect the child</p>}
                            </div>
                            {office && (
                              <span className="flex gap-5">
                                <LinkButton disabled={saving} onClick={() => setOpen({ change: parent.id })}>
                                  Change
                                  <span className="sr-only">{` what ${parent.name} does`}</span>
                                </LinkButton>
                                <LinkButton disabled={saving} className="text-owed hover:text-owed" onClick={() => setOpen({ remove: parent.id })}>
                                  Remove
                                  <span className="sr-only">{` ${parent.name}`}</span>
                                </LinkButton>
                              </span>
                            )}
                          </div>
                        )}
                </li>
              ))}
            </ul>
          )}
      {office && (open === "add"
        ? <AddParent pupil={pupil} onDone={close} />
        : <Button variant="plain" disabled={saving} onClick={() => setOpen("add")}>Add a parent or guardian</Button>)}
    </section>
  );
}

function whatTheyDo({ isPrimary, receivesInvoices }: PupilParent) {
  return [
    isPrimary && "First to call",
    receivesInvoices ? "Gets the bills" : "Does not get the bills",
  ].filter(Boolean).join(". ");
}

function ChangeLink({ pupil, parent, onDone }: { pupil: Pupil; parent: PupilParent; onDone: () => void }) {
  const changed = useRegisterChanged();
  const [link, setLink] = useState<Link>({ ...parent, relationship: parent.relationship ?? "" });
  const save = useMutation({
    mutationKey: CHANGING_PARENTS,
    mutationFn: ({ relationship, isPrimary, receivesInvoices, canCollect }: Link) => answer(api.PATCH("/students/{studentId}/guardians/{guardianId}", {
      params: { path: { studentId: pupil.id, guardianId: parent.id } },
      body: linkToSend({ relationship, isPrimary, receivesInvoices, canCollect }),
    })),
    onSuccess: onDone,
    onSettled: changed,
  });
  return (
    <FormCard title={parent.name} action="Save" pending={save.isPending} error={save.error} onSubmit={() => save.mutate(link)} onCancel={onDone}>
      <p>
        {`This is about ${pupil.givenName} only. `}
        <TextLink href={`/parents/${parent.id}`}>Change their name or phone number</TextLink>
        .
      </p>
      <LinkFields link={link} set={change => setLink(before => ({ ...before, ...change }))} />
    </FormCard>
  );
}

function Remove({ pupil, parent, onDone }: { pupil: Pupil; parent: PupilParent; onDone: () => void }) {
  const changed = useRegisterChanged();
  const remove = useMutation({
    mutationKey: CHANGING_PARENTS,
    mutationFn: () => answer(api.DELETE("/students/{studentId}/guardians/{guardianId}", {
      params: { path: { studentId: pupil.id, guardianId: parent.id } },
    })),
    onSuccess: onDone,
    onSettled: changed,
  });
  return (
    <FormCard
      title={`Remove ${parent.name} from ${pupil.givenName}’s record?`}
      action="Remove"
      doing="Removing…"
      undo
      pending={remove.isPending}
      error={remove.error}
      onSubmit={() => remove.mutate()}
      onCancel={onDone}
    >
      <p>They can no longer collect the child, get the bills, or see anything about the child in the parents’ pages. They stay on the record of any other child here.</p>
    </FormCard>
  );
}
