"use client";

import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";

import { DoorPage } from "@/components/door-page";
import { TextField } from "@/components/field";
import { Problem } from "@/components/page-states";
import { TextLink } from "@/components/text-link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { askForReset } from "@/lib/api/auth";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const ask = useMutation({ mutationFn: () => askForReset(email.trim()) });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!ask.isPending)
      ask.mutate();
  };

  return (
    <DoorPage title="Choose a new password">
      {ask.isSuccess
        ? (
            // The API does not say whether the address has an account, so neither does this.
            <Alert variant="done" role="status">
              {`If ${email.trim()} has an account, a link is on its way to it. It works once, for one hour. If it does not come, look in the spam folder.`}
            </Alert>
          )
        : (
            <form onSubmit={submit} className="space-y-4">
              <TextField
                label="Email"
                hint="We will send a link to it."
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
              />
              <Problem error={ask.error} />
              <Button type="submit" busy={ask.isPending && "Sending…"}>Send the link</Button>
            </form>
          )}
      <p><TextLink href="/sign-in">Back to signing in</TextLink></p>
    </DoorPage>
  );
}
