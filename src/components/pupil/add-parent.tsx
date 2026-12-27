import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { CHANGING_PARENTS, parentsMatching, type Pupil, useRegisterChanged } from "@/lib/register";

import { ContactFields, contactToSend, NOBODY_YET, NOT_A_MOBILE, useContact } from "../parent/contact-fields";
import { FormCard } from "../form-card";
import { TextField } from "../field";
import { type Link, LinkFields, linkToSend } from "./relationship";

type Known = { id: string; name: string } | null;

/**
 * The number first, and only then the rest: a parent with a child here already
 * is on record, and has to stay one person with one number.
 */
export function AddParent({ pupil, onDone }: { pupil: Pupil; onDone: () => void }) {
  const client = useQueryClient();
  const changed = useRegisterChanged();
  const contact = useContact(NOBODY_YET);
  /** Who has the number: somebody, nobody (null), or not looked up yet. */
  const [known, setKnown] = useState<Known | undefined>();
  /** Somebody on this child's record who has the number. */
  const [already, setAlready] = useState<string | null>(null);
  const [link, setLink] = useState<Link>({
    relationship: "",
    isPrimary: pupil.guardians.length === 0,
    receivesInvoices: true,
    canCollect: true,
  });

  const look = useMutation({
    mutationFn: () => client.fetchQuery({ ...parentsMatching(contact.typed.phone.trim()), staleTime: 0 }),
    onSuccess: ([found = null]) => {
      if (found && pupil.guardians.some(parent => parent.id === found.id))
        setAlready(found.name);
      else
        setKnown(found);
    },
  });
  const add = useMutation({
    mutationKey: CHANGING_PARENTS,
    mutationFn: () => answer(api.POST("/students/{id}/guardians", {
      params: { path: { id: pupil.id } },
      body: {
        ...known ? { guardianId: known.id } : { guardian: contactToSend(contact.typed, undefined) },
        ...linkToSend(link),
        relationship: link.relationship.trim() || undefined,
      },
    })),
    onSuccess: onDone,
    onSettled: changed,
  });

  if (known === undefined) {
    return (
      <FormCard
        key="number"
        title="Add a parent or guardian"
        action="Next"
        doing="Looking…"
        pending={look.isPending}
        ready={!contact.problems.phone}
        error={look.error}
        unsure="Nothing has been changed. Press again."
        onSubmit={() => look.mutate()}
        onCancel={onDone}
      >
        {tried => (
          <TextField
            label="Their mobile number"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            // The answer is about the number that was sent, so that is the one it has to stay.
            readOnly={look.isPending}
            hint="It gets the texts from school, and lets them open the parents’ pages"
            value={contact.typed.phone}
            onChange={(e) => {
              contact.set({ phone: e.target.value });
              setAlready(null);
            }}
            problem={already ? `${already} has this number, and is on ${pupil.givenName}’s record already.` : tried && contact.problems.phone && NOT_A_MOBILE}
          />
        )}
      </FormCard>
    );
  }

  const number = contact.typed.phone.trim();

  return (
    <FormCard
      key="rest"
      title={known ? known.name : `Who has ${number}?`}
      action="Add to the record"
      pending={add.isPending}
      ready={Boolean(known || contact.ready)}
      error={add.error}
      unsure="Go back and look at the list first. If they are in it, this was done."
      onSubmit={() => add.mutate()}
      onCancel={() => {
        add.reset();
        setKnown(undefined);
      }}
    >
      {tried => (
        <>
          {known
            ? <p>{`${number} is on record as ${known.name}’s. If that is right, say what they are to ${pupil.givenName}. If not, go back and check the number.`}</p>
            : <ContactFields contact={contact} tried={tried} phoneKnown />}
          <LinkFields link={link} set={change => setLink(before => ({ ...before, ...change }))} />
        </>
      )}
    </FormCard>
  );
}
