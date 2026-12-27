import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { phone } from "@/lib/phone";
import { type Parent, useRegisterChanged } from "@/lib/register";

import { Facts } from "../facts";
import { FormCard } from "../form-card";
import { LinkButton, PlainLink } from "../text-link";
import { ContactFields, contactOf, contactToSend, useContact } from "./contact-fields";

/** How to reach a parent. */
export function ParentContact({ parent }: { parent: Parent }) {
  const [changing, setChanging] = useState(false);
  if (changing)
    return <ChangeContact parent={parent} onDone={() => setChanging(false)} />;
  return (
    <section aria-labelledby="contact" className="space-y-3">
      <h2 id="contact">Contact</h2>
      <Facts
        of={{
          "Mobile number": <PlainLink href={`tel:${parent.phone}`}>{phone(parent.phone)}</PlainLink>,
          "Another number": parent.altPhone && <PlainLink href={`tel:${parent.altPhone}`}>{phone(parent.altPhone)}</PlainLink>,
          "Email": parent.email,
          "National ID number": parent.nationalId,
          "Work": parent.occupation,
        }}
      />
      <LinkButton onClick={() => setChanging(true)}>Change the details</LinkButton>
    </section>
  );
}

function ChangeContact({ parent, onDone }: { parent: Parent; onDone: () => void }) {
  const changed = useRegisterChanged();
  const contact = useContact(contactOf(parent));
  const save = useMutation({
    mutationFn: () => answer(api.PATCH("/guardians/{id}", { params: { path: { id: parent.id } }, body: contactToSend(contact.typed, null) })),
    onSuccess: onDone,
    onSettled: changed,
  });
  return (
    <FormCard title="Change the details" action="Save" pending={save.isPending} ready={contact.ready} error={save.error} onSubmit={() => save.mutate()} onCancel={onDone}>
      {tried => (
        <ContactFields
          contact={contact}
          tried={tried}
          phoneHint={parent.userId ? "Changing it signs them out for good. They sign in again with the new number." : undefined}
        />
      )}
    </FormCard>
  );
}
