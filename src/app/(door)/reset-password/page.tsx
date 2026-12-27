"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useState } from "react";

import { DoorPage } from "@/components/door-page";
import { NewPassword, passwordProblem } from "@/components/new-password";
import { Problem } from "@/components/page-states";
import { TextLink } from "@/components/text-link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { NoAnswer, Refusal } from "@/lib/api/answer";
import { resetPassword } from "@/lib/api/auth";
import { toFirstProblem } from "@/lib/first-problem";

export default function ResetPassword() {
  return (
    <DoorPage title="Choose a new password">
      <Suspense>
        <ResetForm />
      </Suspense>
    </DoorPage>
  );
}

function ResetForm() {
  const token = useSearchParams().get("token");
  const [password, setPassword] = useState("");
  const [checked, setChecked] = useState(false);
  const reset = useMutation({ mutationFn: () => resetPassword(token!, password) });

  if (!token || (reset.error instanceof Refusal && reset.error.code === "INVALID_TOKEN")) {
    return (
      <>
        <p>This link has been used already, or has run out.</p>
        <p><TextLink href="/forgot-password">Ask for a new one</TextLink></p>
      </>
    );
  }

  if (reset.isSuccess) {
    return (
      <>
        <Alert variant="done" role="status">Your password is changed, and every device that was signed in has been signed out.</Alert>
        <Button asChild><Link href="/sign-in">Sign in</Link></Button>
      </>
    );
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setChecked(true);
    if (passwordProblem(password))
      toFirstProblem(event.currentTarget);
    else if (!reset.isPending)
      reset.mutate();
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <NewPassword value={password} onChange={setPassword} checked={checked} />
      {reset.error instanceof NoAnswer
        ? (
            <Alert variant="problem" role="alert">
              There was no answer, so your password may or may not be changed. <TextLink href="/sign-in">Try signing in</TextLink> with
              the new one. If that does not work, come back to this link.
            </Alert>
          )
        : <Problem error={reset.error} />}
      <Button type="submit" busy={reset.isPending && "Changing it…"}>Change my password</Button>
    </form>
  );
}
