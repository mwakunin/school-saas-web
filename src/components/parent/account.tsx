import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { type Parent, useRegisterChanged } from "@/lib/register";

import { TextField } from "../field";
import { FormCard } from "../form-card";
import { Button } from "../ui/button";

/** Whether a parent can open the parents' pages, and the office's way of letting them in or out. */
export function ParentAccount({ parent }: { parent: Parent }) {
  const [open, setOpen] = useState(false);
  const { userId } = parent;
  return (
    <section aria-labelledby="account" className="space-y-3">
      <h2 id="account">Parents’ pages</h2>
      {open
        ? userId
          ? <Unlink parent={parent} userId={userId} onDone={() => setOpen(false)} />
          : <LinkAccount parent={parent} onDone={() => setOpen(false)} />
        : (
            <>
              <p className="max-w-prose">
                {userId
                  ? "They have an account, and see their children’s fees, results and report cards in it."
                  : "They have no account yet. Usually they need nothing from you: they sign in with their mobile number, and the school’s record of it finds their children."}
              </p>
              <Button variant="plain" onClick={() => setOpen(true)}>{userId ? "Take the account off" : "Connect an account by email"}</Button>
            </>
          )}
    </section>
  );
}

function LinkAccount({ parent, onDone }: { parent: Parent; onDone: () => void }) {
  const changed = useRegisterChanged();
  const [email, setEmail] = useState(parent.email ?? "");
  const link = useMutation({
    mutationFn: () => answer(api.POST("/guardians/{id}/link", { params: { path: { id: parent.id } }, body: { email: email.trim() } })),
    onSuccess: onDone,
    onSettled: changed,
  });
  const problem = /^\S+@\S+\.\S+$/.test(email.trim()) ? null : "Type the address they signed up with.";
  return (
    <FormCard title="Connect an account by email" action="Connect it" doing="Connecting…" pending={link.isPending} ready={!problem} error={link.error} onSubmit={() => link.mutate()} onCancel={onDone}>
      {tried => (
        <>
          <p>{`For somebody who cannot get texts, or signed up with other details. Check who they are first: whoever has this account will see everything about ${parent.students.length > 0 ? parent.students.map(child => child.givenName).join(" and ") : "their children"}.`}</p>
          <TextField label="The email address of their account" type="email" inputMode="email" autoComplete="off" maxLength={254} value={email} onChange={e => setEmail(e.target.value)} problem={tried && problem} />
        </>
      )}
    </FormCard>
  );
}

function Unlink({ parent, userId, onDone }: { parent: Parent; userId: string; onDone: () => void }) {
  const changed = useRegisterChanged();
  const unlink = useMutation({
    mutationFn: () => answer(api.POST("/guardians/{id}/unlink", { params: { path: { id: parent.id } }, body: { userId } })),
    onSuccess: onDone,
    onSettled: changed,
  });
  return (
    <FormCard title="Take the account off?" action="Take it off" doing="Taking it off…" undo pending={unlink.isPending} error={unlink.error} onSubmit={() => unlink.mutate()} onCancel={onDone}>
      <p>{`The account no longer sees ${parent.name}’s children. For a parent who lost their account, or one that was connected by mistake. If their number or email here is wrong too, change it first, or the same account can connect itself again.`}</p>
    </FormCard>
  );
}
