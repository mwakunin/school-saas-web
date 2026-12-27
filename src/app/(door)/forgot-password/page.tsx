"use client";

import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";

import { DoorPage } from "@/components/door-page";
import { TextField } from "@/components/field";
import { Problem } from "@/components/page-states";
import { TextLink } from "@/components/text-link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { NoAnswer } from "@/lib/api/answer";
import { askForReset } from "@/lib/api/auth";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const ask = useMutation({ mutationFn: askForReset });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!ask.isPending)
      ask.mutate(email.trim());
  };

  return (
    <DoorPage title="Choose a new password">
      {ask.isSuccess
        ? (
            // The API does not say whether the address has an account, so neither does this.
            <Alert variant="done" role="status">
              {`If ${ask.variables} has an account, a link is on its way to it. It works once, for one hour. If it does not come, look in the spam folder.`}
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
              {ask.error instanceof NoAnswer
                ? <Alert variant="problem" role="alert">There was no answer, so the link may or may not be on its way. You can press again.</Alert>
                : <Problem error={ask.error} />}
              <Button type="submit" busy={ask.isPending && "Sending…"}>Send the link</Button>
            </form>
          )}
      <p><TextLink href="/sign-in">Back to signing in</TextLink></p>
    </DoorPage>
  );
}
